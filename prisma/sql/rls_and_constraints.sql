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
-- 3. ROW-LEVEL SECURITY (RLS) UNTUK MULTI-TENANT DATA & ANTI-CHEAT
-- ============================================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_pinned_formations ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_material_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_options ENABLE ROW LEVEL SECURITY;

-- Kebijakan isolasi data per peserta (kompatibel dengan Supabase auth.uid())
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'users' AND policyname = 'users_self_access'
  ) THEN
    CREATE POLICY users_self_access ON users
      FOR ALL
      USING (id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
      WITH CHECK (id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'exam_attempts' AND policyname = 'exam_attempts_owner'
  ) THEN
    CREATE POLICY exam_attempts_owner ON exam_attempts
      FOR ALL
      USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
      WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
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
            AND ea.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'user_pinned_formations' AND policyname = 'pinned_formations_owner'
  ) THEN
    CREATE POLICY pinned_formations_owner ON user_pinned_formations
      FOR ALL
      USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
      WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'user_material_bookmarks' AND policyname = 'bookmarks_owner'
  ) THEN
    CREATE POLICY bookmarks_owner ON user_material_bookmarks
      FOR ALL
      USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
      WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'mini_quiz_attempts' AND policyname = 'mini_quiz_owner'
  ) THEN
    CREATE POLICY mini_quiz_owner ON mini_quiz_attempts
      FOR ALL
      USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
      WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
  END IF;

  -- Kunci jawaban di question_options hanya boleh dibaca oleh backend server/service role,
  -- bukan query langsung dari klien anon/authenticated browser.
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'question_options' AND policyname = 'question_options_server_only'
  ) THEN
    CREATE POLICY question_options_server_only ON question_options
      FOR SELECT
      USING (current_setting('app.is_service_role', true) = 'true');
  END IF;
END $$;
