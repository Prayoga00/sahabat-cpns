-- Sahabat CPNS — PostgreSQL Constraints, Indexes & Row-Level Security (RLS)
-- Jalankan file ini setelah `prisma migrate deploy` di Supabase / PostgreSQL.
-- Semua DDL bersifat idempoten menggunakan DO $$ ... IF NOT EXISTS.

-- ============================================================================
-- 1. INDEKS GIN UNTUK PENCARIAN ARRAY JURUSAN FORMASI (< 300ms target)
-- ============================================================================
CREATE INDEX IF NOT EXISTS formations_majors_gin_idx
  ON formations USING gin (majors);

CREATE INDEX IF NOT EXISTS formations_special_reqs_gin_idx
  ON formations USING gin (special_requirements);

-- Partial index untuk mempercepat query sesi ujian yang sedang berjalan
CREATE INDEX IF NOT EXISTS exam_attempts_active_idx
  ON exam_attempts (user_id, server_end_time)
  WHERE status = 'IN_PROGRESS';

-- ============================================================================
-- 2. CHECK CONSTRAINTS INTEGRITAS DOMAIN SKD & FORMASI
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_exam_regulations_duration'
  ) THEN
    ALTER TABLE exam_regulations
      ADD CONSTRAINT chk_exam_regulations_duration
      CHECK (duration_minutes BETWEEN 60 AND 180);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_question_options_weight'
  ) THEN
    ALTER TABLE question_options
      ADD CONSTRAINT chk_question_options_weight
      CHECK (score_weight BETWEEN 0 AND 5);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_exam_attempts_scores'
  ) THEN
    ALTER TABLE exam_attempts
      ADD CONSTRAINT chk_exam_attempts_scores
      CHECK (
        score_twk BETWEEN 0 AND 150 AND
        score_tiu BETWEEN 0 AND 175 AND
        score_tkp BETWEEN 0 AND 225 AND
        total_score BETWEEN 0 AND 550 AND
        server_end_time > started_at
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_attempt_answers_time_score'
  ) THEN
    ALTER TABLE attempt_answers
      ADD CONSTRAINT chk_attempt_answers_time_score
      CHECK (time_spent_sec >= 0 AND awarded_score BETWEEN 0 AND 5);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_formations_quota_salary'
  ) THEN
    ALTER TABLE formations
      ADD CONSTRAINT chk_formations_quota_salary
      CHECK (quota > 0 AND estimated_applicants >= 0 AND salary_max >= salary_min);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_pinned_formations_slot'
  ) THEN
    ALTER TABLE user_pinned_formations
      ADD CONSTRAINT chk_pinned_formations_slot
      CHECK (slot_order BETWEEN 1 AND 3);
  END IF;
END $$;

-- ============================================================================
-- 3. ROW-LEVEL SECURITY (RLS) UNTUK SELURUH TABEL PUBLIC & ANTI-CHEAT
-- ============================================================================
ALTER TABLE exam_regulations ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_material_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_package_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_draft_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE drilling_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE formations ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_pinned_formations ENABLE ROW LEVEL SECURITY;
ALTER TABLE formation_ranking_snapshots ENABLE ROW LEVEL SECURITY;

-- Kebijakan katalog publik (hanya baca untuk anon/authenticated) dan isolasi ketat server-only untuk bank soal/kunci jawaban
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'exam_regulations' AND policyname = 'exam_regulations_public_read') THEN
    CREATE POLICY exam_regulations_public_read ON exam_regulations FOR SELECT TO anon, authenticated USING (is_active = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'learning_topics' AND policyname = 'learning_topics_public_read') THEN
    CREATE POLICY learning_topics_public_read ON learning_topics FOR SELECT TO anon, authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'learning_materials' AND policyname = 'learning_materials_public_read') THEN
    CREATE POLICY learning_materials_public_read ON learning_materials FOR SELECT TO anon, authenticated USING (is_published = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'exam_packages' AND policyname = 'exam_packages_public_read') THEN
    CREATE POLICY exam_packages_public_read ON exam_packages FOR SELECT TO anon, authenticated USING (is_published = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'exam_package_questions' AND policyname = 'exam_package_questions_public_read') THEN
    CREATE POLICY exam_package_questions_public_read ON exam_package_questions FOR SELECT TO anon, authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'formations' AND policyname = 'formations_public_read') THEN
    CREATE POLICY formations_public_read ON formations FOR SELECT TO anon, authenticated USING (is_active = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'formation_ranking_snapshots' AND policyname = 'ranking_snapshots_public_read') THEN
    CREATE POLICY ranking_snapshots_public_read ON formation_ranking_snapshots FOR SELECT TO anon, authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'users' AND policyname = 'users_self_access'
  ) THEN
    CREATE POLICY users_self_access ON users
      FOR ALL
      USING (id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid)
      WITH CHECK (id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'exam_attempts' AND policyname = 'exam_attempts_owner'
  ) THEN
    CREATE POLICY exam_attempts_owner ON exam_attempts
      FOR ALL
      USING (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid)
      WITH CHECK (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'attempt_answers' AND policyname = 'attempt_answers_owner'
  ) THEN
    CREATE POLICY attempt_answers_owner ON attempt_answers
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM exam_attempts ea
          WHERE ea.id = attempt_answers.attempt_id
            AND ea.user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'exam_draft_answers' AND policyname = 'exam_draft_answers_owner'
  ) THEN
    CREATE POLICY exam_draft_answers_owner ON exam_draft_answers
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM exam_attempts ea
          WHERE ea.id = exam_draft_answers.attempt_id
            AND ea.user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'drilling_sessions' AND policyname = 'drilling_sessions_owner'
  ) THEN
    CREATE POLICY drilling_sessions_owner ON drilling_sessions
      FOR ALL
      USING (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid)
      WITH CHECK (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'user_pinned_formations' AND policyname = 'pinned_formations_owner'
  ) THEN
    CREATE POLICY pinned_formations_owner ON user_pinned_formations
      FOR ALL
      USING (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid)
      WITH CHECK (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'user_material_bookmarks' AND policyname = 'bookmarks_owner'
  ) THEN
    CREATE POLICY bookmarks_owner ON user_material_bookmarks
      FOR ALL
      USING (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid)
      WITH CHECK (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'mini_quiz_attempts' AND policyname = 'mini_quiz_owner'
  ) THEN
    CREATE POLICY mini_quiz_owner ON mini_quiz_attempts
      FOR ALL
      USING (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid)
      WITH CHECK (user_id = NULLIF((SELECT current_setting('app.current_user_id', true)), '')::uuid);
  END IF;

  -- Pembahasan di questions & kunci jawaban di question_options hanya boleh dibaca
  -- oleh backend server / Edge Function (service_role), bukan REST Data API klien.
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'questions' AND policyname = 'questions_server_only'
  ) THEN
    CREATE POLICY questions_server_only ON questions
      FOR SELECT
      USING ((SELECT current_setting('app.is_service_role', true)) = 'true');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'question_options' AND policyname = 'question_options_server_only'
  ) THEN
    CREATE POLICY question_options_server_only ON question_options
      FOR SELECT
      USING ((SELECT current_setting('app.is_service_role', true)) = 'true');
  END IF;
END $$;

-- ============================================================================
-- 4. SKEMA & RLS UNTUK TRYOUT PACKAGES, USER ENTITLEMENTS & TRANSACTIONS
-- ============================================================================
ALTER TABLE IF EXISTS tryout_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS user_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS transactions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_entitlements')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_entitlements_non_negative') THEN
    ALTER TABLE user_entitlements
      ADD CONSTRAINT chk_user_entitlements_non_negative
      CHECK (tryout_quota >= 0 AND drilling_quota >= 0);
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'transactions')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_transactions_valid') THEN
    ALTER TABLE transactions
      ADD CONSTRAINT chk_transactions_valid
      CHECK (
        amount >= 0 AND
        quota_granted >= 0 AND
        drilling_quota_granted >= 0 AND
        status IN ('pending', 'paid', 'expired', 'failed')
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'tryout_packages')
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'tryout_packages' AND policyname = 'tryout_packages_public_read') THEN
    CREATE POLICY tryout_packages_public_read ON tryout_packages
      FOR SELECT TO anon, authenticated USING (is_published = true);
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_entitlements')
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_entitlements' AND policyname = 'user_entitlements_owner_read') THEN
    CREATE POLICY user_entitlements_owner_read ON user_entitlements
      FOR SELECT TO authenticated
      USING (user_id = (SELECT auth.uid()));
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'transactions')
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'transactions' AND policyname = 'transactions_owner_read') THEN
    CREATE POLICY transactions_owner_read ON transactions
      FOR SELECT TO authenticated
      USING (user_id = (SELECT auth.uid()));
  END IF;
END $$;
