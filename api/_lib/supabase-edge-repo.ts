import { randomUUID } from 'node:crypto';
import type { FormationsQueryParams } from '../../src/types/api.js';
import type {
  ApplicantTrack,
  AttemptStatus,
  DraftAnswer,
  EducationLevel,
  ExamAttemptRecord,
  ExamPackageRecord,
  ExamRegulationRecord,
  FormationNeedType,
  FormationRecord,
  GradedAnswerRecord,
  InstitutionType,
  LearningMaterialRecord,
  LearningTopicRecord,
  OptionKey,
  PackageBillingCode,
  PinnedFormationRecord,
  QuestionRecord,
  TestCategory,
  TransactionRecord,
  TryoutMode,
  UserEntitlementRecord,
  UserProfileRecord,
} from '../../src/types/domain.js';
import type {
  DrillingGradedSummary,
  DrillingHistoryItem,
  DrillingSessionQuestionRef,
  DrillingSessionStatus,
  DrillingTimingMode,
  StoredDrillingSession,
} from '../../src/types/drilling.js';
import type { DrillingSessionRefRecord } from './drilling-selector.js';
import {
  SEED_RANKING_SNAPSHOTS,
  type SeedRankingSnapshot,
} from '../../src/data/seed-data.js';
import {
  applyFormationFilterAndSort,
  buildUpdatedPinnedList,
  type AppRepository,
  type AuthRepoCapabilities,
  type AuthRepoLoginResult,
  type DrillingPoolQuestionMeta,
  type MfaRepoEnrollResult,
  type MfaRepoStatus,
  type MfaRepoVerifyResult,
} from './repository.js';

type Row = Record<string, unknown>;

function deriveCompetitorScores(
  packageId: string,
  formationId: string,
  medianScore: number,
  p90Score: number
): number[] {
  const exact = SEED_RANKING_SNAPSHOTS.find(
    (s) => s.packageId === packageId && s.formationId === formationId
  );
  if (exact) return exact.sampleCompetitorScores;

  const byFormation = SEED_RANKING_SNAPSHOTS.find(
    (s) => s.formationId === formationId
  );
  if (byFormation) return byFormation.sampleCompetitorScores;

  const high = Math.max(p90Score + 24, medianScore + 60);
  const low = Math.max(180, medianScore - 75);
  const scores: number[] = [];
  const total = 24;
  for (let i = 0; i < total; i++) {
    const ratio = i / (total - 1);
    scores.push(Math.round(high - (high - low) * ratio));
  }
  return scores;
}

export class SupabaseEdgeRepository implements AppRepository {
  public readonly mode = 'supabase' as const;
  private readonly endpointUrl: string;
  private readonly bearerToken: string;

  constructor(supabaseUrl: string, bearerToken: string) {
    const trimmedUrl = supabaseUrl.replace(/\/+$/, '');
    this.endpointUrl = `${trimmedUrl}/functions/v1/sahabat-cpns-api`;
    this.bearerToken = bearerToken;
  }

  private async invoke<T>(action: string, payload: Row = {}): Promise<T> {
    const res = await fetch(this.endpointUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.bearerToken}`,
        apikey: this.bearerToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action, payload }),
    });

    const text = await res.text();
    let parsed: { data?: T; error?: string; code?: string } & Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as typeof parsed;
    } catch {
      throw new Error(`Invalid response from Supabase Edge Function (${res.status})`);
    }

    if (!res.ok) {
      if (parsed.code === 'CONFLICT') {
        throw new Error('ATTEMPT_ALREADY_SUBMITTED');
      }
      if (parsed.code === 'EMAIL_ALREADY_EXISTS') {
        throw new Error('EMAIL_ALREADY_EXISTS');
      }
      if (parsed.code === 'INVALID_CREDENTIALS') {
        throw new Error('INVALID_CREDENTIALS');
      }
      if (parsed.code === 'INVALID_OTP') {
        throw new Error('INVALID_OTP');
      }
      if (parsed.code === 'NOT_FOUND') {
        throw new Error('NOT_FOUND');
      }
      if (parsed.code === 'PROVIDER_DISABLED') {
        throw new Error(
          `PROVIDER_DISABLED:${parsed.error ?? 'Provider OAuth belum aktif'}`
        );
      }
      if (parsed.code === 'VALIDATION_ERROR') {
        throw new Error(`VALIDATION_ERROR:${parsed.error ?? 'Input tidak valid'}`);
      }
      throw new Error(parsed.error || `Supabase Edge Function failed (${res.status})`);
    }

    return (parsed.data !== undefined ? parsed.data : parsed) as T;
  }

  private mapRegulation(r: Row): ExamRegulationRecord {
    return {
      id: String(r.id),
      fiscalYear: Number(r.fiscal_year),
      track: r.track as ApplicantTrack,
      label: String(r.label),
      description: String(r.description),
      durationMinutes: Number(r.duration_minutes),
      totalQuestions: Number(r.total_questions),
      pgTwk: r.pg_twk === null || r.pg_twk === undefined ? null : Number(r.pg_twk),
      pgTiu: r.pg_tiu === null || r.pg_tiu === undefined ? null : Number(r.pg_tiu),
      pgTkp: r.pg_tkp === null || r.pg_tkp === undefined ? null : Number(r.pg_tkp),
      pgTotalMin:
        r.pg_total_min === null || r.pg_total_min === undefined
          ? null
          : Number(r.pg_total_min),
      isActive: Boolean(r.is_active),
    };
  }

  private mapUser(u: Row): UserProfileRecord {
    return {
      id: String(u.id),
      email: String(u.email),
      fullName: String(u.full_name),
      selectedTrack: u.selected_track as ApplicantTrack,
      educationLevel: (u.education_level as EducationLevel | null) ?? null,
      major: (u.major as string | null) ?? null,
      onboardingCompleted: Boolean(u.onboarding_completed),
    };
  }

  private mapTopic(t: Row): LearningTopicRecord {
    return {
      id: String(t.id),
      category: t.category as TestCategory,
      slug: String(t.slug),
      name: String(t.name),
      parentGroup: String(t.parent_group),
      description: String(t.description),
      sortOrder: Number(t.sort_order),
      is2026Priority: Boolean(t.is_2026_priority),
    };
  }

  private mapQuestion(q: Row): QuestionRecord {
    const rawOpts = Array.isArray(q.options) ? (q.options as Row[]) : [];
    return {
      id: String(q.id),
      topicId: String(q.topic_id),
      topicSlug: String(q.topic_slug ?? ''),
      topicName: String(q.topic_name ?? ''),
      category: q.category as TestCategory,
      subTopicTag: String(q.sub_topic_tag),
      difficulty: Math.min(3, Math.max(1, Number(q.difficulty ?? 2))) as 1 | 2 | 3,
      questionText: String(q.question_text),
      imageUrl: (q.image_url as string | null) ?? null,
      explanationMarkdown: String(q.explanation_markdown),
      isMiniQuizOnly: Boolean(q.is_mini_quiz_only),
      options: rawOpts
        .slice()
        .sort((a, b) => String(a.option_key).localeCompare(String(b.option_key)))
        .map((o) => ({
          optionKey: o.option_key as OptionKey,
          optionText: String(o.option_text),
          imageUrl: (o.image_url as string | null) ?? null,
          isCorrect: Boolean(o.is_correct),
          scoreWeight: Number(o.score_weight),
          rationale: (o.rationale as string | null) ?? null,
        })),
    };
  }

  private mapAttempt(a: Row): ExamAttemptRecord {
    return {
      id: String(a.id),
      userId: String(a.user_id),
      packageId: String(a.package_id),
      regulationId: String(a.regulation_id),
      appliedTrack: a.applied_track as ApplicantTrack,
      status: a.status as AttemptStatus,
      durationMinutes: Number(a.duration_minutes),
      startedAt: new Date(String(a.started_at)).toISOString(),
      serverEndTime: new Date(String(a.server_end_time)).toISOString(),
      submittedAt: a.submitted_at ? new Date(String(a.submitted_at)).toISOString() : null,
      scoreTwk: Number(a.score_twk ?? 0),
      scoreTiu: Number(a.score_tiu ?? 0),
      scoreTkp: Number(a.score_tkp ?? 0),
      totalScore: Number(a.total_score ?? 0),
      isPassedTwk: Boolean(a.is_passed_twk),
      isPassedTiu: Boolean(a.is_passed_tiu),
      isPassedTkp: Boolean(a.is_passed_tkp),
      isPassedPg: Boolean(a.is_passed_pg),
      answeredCount: Number(a.answered_count ?? 0),
      totalTimeSpentSec: Number(a.total_time_spent_sec ?? 0),
    };
  }

  private mapFormation(f: Row): FormationRecord {
    return {
      id: String(f.id),
      fiscalYear: Number(f.fiscal_year),
      institutionCode: String(f.institution_code),
      institutionName: String(f.institution_name),
      institutionType: f.institution_type as InstitutionType,
      workUnit: String(f.work_unit),
      positionName: String(f.position_name),
      educationLevel: f.education_level as EducationLevel,
      majors: Array.isArray(f.majors) ? (f.majors as string[]) : [],
      needType: f.need_type as FormationNeedType,
      placementLocation: String(f.placement_location),
      province: String(f.province),
      quota: Number(f.quota),
      estimatedApplicants: Number(f.estimated_applicants),
      tighteningRatio: Number(f.tightening_ratio),
      salaryMin: Number(f.salary_min),
      salaryMax: Number(f.salary_max),
      jobDescription: String(f.job_description),
      specialRequirements: Array.isArray(f.special_requirements)
        ? (f.special_requirements as string[])
        : [],
      maxAgeYears:
        f.max_age_years === null || f.max_age_years === undefined
          ? null
          : Number(f.max_age_years),
      requiresStr: Boolean(f.requires_str),
      englishCertMin: (f.english_cert_min as string | null) ?? null,
      isActive: Boolean(f.is_active),
    };
  }

  private mapPackage(p: Row, refs: Row[]): ExamPackageRecord {
    return {
      id: String(p.id),
      code: String(p.code),
      title: String(p.title),
      description: String(p.description),
      mode: p.mode as TryoutMode,
      bundleId: (p.bundle_id as ExamPackageRecord['bundleId']) ?? undefined,
      partNumber:
        p.part_number === null || p.part_number === undefined
          ? undefined
          : Number(p.part_number),
      packageNumber:
        p.package_number === null || p.package_number === undefined
          ? p.part_number === null || p.part_number === undefined
            ? undefined
            : Number(p.part_number)
          : Number(p.package_number),
      isFree: Boolean(p.is_free ?? String(p.code) === 'SKD-2026-PART-01'),
      totalQuestions: Number(p.total_questions),
      twkCount: Number(p.twk_count),
      tiuCount: Number(p.tiu_count),
      tkpCount: Number(p.tkp_count),
      scheduledStartAt: p.scheduled_start_at
        ? new Date(String(p.scheduled_start_at)).toISOString()
        : null,
      scheduledEndAt: p.scheduled_end_at
        ? new Date(String(p.scheduled_end_at)).toISOString()
        : null,
      isPublished: Boolean(p.is_published),
      questionRefs: refs
        .slice()
        .sort((a, b) => Number(a.question_number) - Number(b.question_number))
        .map((r) => ({
          questionNumber: Number(r.question_number),
          questionId: String(r.question_id),
        })),
    };
  }

  private mapDrillingSession(row: Row): StoredDrillingSession {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      title: String(row.title),
      categories: Array.isArray(row.categories) ? (row.categories as TestCategory[]) : [],
      selectedTopicSlugs: Array.isArray(row.selected_topic_slugs)
        ? (row.selected_topic_slugs as string[])
        : [],
      timingMode: row.timing_mode as DrillingTimingMode,
      durationMinutes: Number(row.duration_minutes),
      perQuestionSeconds: Number(row.per_question_seconds),
      status: row.status as DrillingSessionStatus,
      currentIndex: Number(row.current_index ?? 0),
      questionRefs: Array.isArray(row.question_refs)
        ? (row.question_refs as DrillingSessionQuestionRef[])
        : [],
      drafts: (row.drafts_json as Record<string, DraftAnswer>) ?? {},
      gradedSummary: (row.graded_summary as DrillingGradedSummary | null) ?? null,
      startedAt: new Date(String(row.started_at)).toISOString(),
      serverEndTime: new Date(String(row.server_end_time)).toISOString(),
      submittedAt: row.submitted_at ? new Date(String(row.submitted_at)).toISOString() : null,
    };
  }

  async getRegulations(fiscalYear = 2026): Promise<ExamRegulationRecord[]> {
    const rows = await this.invoke<Row[]>('getRegulations', { fiscalYear });
    return rows.map((r) => this.mapRegulation(r));
  }

  async getRegulationByTrack(
    track: ApplicantTrack,
    fiscalYear = 2026
  ): Promise<ExamRegulationRecord | null> {
    const regs = await this.getRegulations(fiscalYear);
    return regs.find((r) => r.track === track) ?? null;
  }

  async getUserById(userId: string): Promise<UserProfileRecord | null> {
    const row = await this.invoke<Row | null>('getUserById', { userId });
    return row ? this.mapUser(row) : null;
  }

  private mapAuthLoginResult(res: Row): AuthRepoLoginResult {
    const rawUser = (res.user as Row | undefined) ?? res;
    return {
      user: this.mapUser(rawUser),
      accessToken: typeof res.accessToken === 'string' ? res.accessToken : undefined,
      refreshToken: typeof res.refreshToken === 'string' ? res.refreshToken : undefined,
      mfaRequired: Boolean(res.mfaRequired),
      mfaFactorId: typeof res.mfaFactorId === 'string' ? res.mfaFactorId : null,
      aal: res.aal === 'aal2' ? 'aal2' : 'aal1',
    };
  }

  async registerAuthAccount(input: {
    fullName: string;
    username?: string;
    phoneNumber?: string;
    email: string;
    password: string;
    educationLevel?: EducationLevel;
    major?: string;
  }): Promise<AuthRepoLoginResult> {
    const res = await this.invoke<Row>('authRegister', input);
    return this.mapAuthLoginResult(res);
  }

  async authenticateWithPassword(
    email: string,
    password: string
  ): Promise<AuthRepoLoginResult> {
    const res = await this.invoke<Row>('authLogin', { email, password });
    return this.mapAuthLoginResult(res);
  }

  async requestPasswordReset(email: string, redirectTo?: string): Promise<void> {
    await this.invoke('authForgotPassword', { email, redirectTo });
  }

  async getAuthCapabilities(): Promise<AuthRepoCapabilities> {
    return this.invoke<AuthRepoCapabilities>('authCapabilities', {});
  }

  async getGoogleOAuthUrl(input: {
    redirectTo: string;
    codeChallenge: string;
  }): Promise<{ enabled: boolean; url?: string }> {
    return this.invoke<{ enabled: boolean; url?: string }>(
      'authOAuthGoogleUrl',
      input
    );
  }

  async exchangeGoogleOAuth(input: {
    authCode?: string;
    codeVerifier?: string;
    accessToken?: string;
    refreshToken?: string;
  }): Promise<AuthRepoLoginResult> {
    const res = await this.invoke<Row>('authOAuthExchange', input);
    return this.mapAuthLoginResult(res);
  }

  async listMfaStatus(userId: string): Promise<MfaRepoStatus> {
    return this.invoke<MfaRepoStatus>('mfaListStatus', { userId });
  }

  async enrollMfaTotp(input: {
    userId: string;
    email: string;
    friendlyName?: string;
    accessToken?: string;
    refreshToken?: string;
  }): Promise<MfaRepoEnrollResult> {
    return this.invoke<MfaRepoEnrollResult>('mfaEnroll', input);
  }

  async verifyMfaTotp(input: {
    userId: string;
    factorId: string;
    code: string;
    accessToken?: string;
    refreshToken?: string;
  }): Promise<MfaRepoVerifyResult> {
    const res = await this.invoke<Row>('mfaVerify', input);
    return {
      verified: true,
      user: this.mapUser((res.user as Row | undefined) ?? res),
      accessToken: typeof res.accessToken === 'string' ? res.accessToken : undefined,
      refreshToken: typeof res.refreshToken === 'string' ? res.refreshToken : undefined,
      aal: 'aal2',
    };
  }

  async unenrollMfaTotp(input: { userId: string; factorId: string }): Promise<void> {
    await this.invoke('mfaUnenroll', input);
  }

  async updateUserProfile(
    userId: string,
    patch: {
      selectedTrack: ApplicantTrack;
      educationLevel?: EducationLevel;
      major?: string;
    }
  ): Promise<UserProfileRecord | null> {
    const row = await this.invoke<Row | null>('updateUserTrack', {
      userId,
      track: patch.selectedTrack,
      educationLevel: patch.educationLevel,
      major: patch.major,
    });
    return row ? this.mapUser(row) : null;
  }

  async getTopics(category?: TestCategory): Promise<LearningTopicRecord[]> {
    const res = await this.invoke<{ topics: Row[]; materials: Row[] }>(
      'getTopicsAndMaterials'
    );
    const all = res.topics.map((t) => this.mapTopic(t));
    return category ? all.filter((t) => t.category === category) : all;
  }

  async getMaterials(params?: {
    category?: TestCategory;
    topicSlug?: string;
  }): Promise<LearningMaterialRecord[]> {
    const res = await this.invoke<{ topics: Row[]; materials: Row[] }>(
      'getTopicsAndMaterials'
    );
    const topicById = new Map(res.topics.map((t) => [String(t.id), this.mapTopic(t)]));

    const mapped: LearningMaterialRecord[] = [];
    for (const m of res.materials) {
      const topic = topicById.get(String(m.topic_id));
      if (!topic) continue;
      if (params?.category && topic.category !== params.category) continue;
      if (params?.topicSlug && topic.slug !== params.topicSlug) continue;
      mapped.push({
        id: String(m.id),
        topicId: topic.id,
        topicSlug: topic.slug,
        category: topic.category,
        slug: String(m.slug),
        title: String(m.title),
        summary: String(m.summary),
        contentMarkdown: String(m.content_markdown),
        cheatsheetMarkdown: String(m.cheatsheet_markdown),
        estimatedReadMinutes: Number(m.estimated_read_minutes),
        sortOrder: Number(m.sort_order),
        isPublished: Boolean(m.is_published),
      });
    }

    return mapped;
  }

  async getPublishedPackages(): Promise<ExamPackageRecord[]> {
    const res = await this.invoke<{ packages: Row[]; packageQuestions: Row[] }>(
      'listPublishedPackages'
    );
    const refsByPkg = new Map<string, Row[]>();
    for (const r of res.packageQuestions) {
      const pkgId = String(r.package_id);
      const list = refsByPkg.get(pkgId) ?? [];
      list.push(r);
      refsByPkg.set(pkgId, list);
    }
    return res.packages.map((p) =>
      this.mapPackage(p, refsByPkg.get(String(p.id)) ?? [])
    );
  }

  async getPackageWithQuestions(packageId: string): Promise<{
    examPackage: ExamPackageRecord;
    questions: Array<{ questionNumber: number; question: QuestionRecord }>;
  } | null> {
    const res = await this.invoke<{ package: Row | null; packageQuestions: Row[] }>(
      'getPackageById',
      { packageId }
    );
    if (!res.package) return null;

    const examPackage = this.mapPackage(res.package, res.packageQuestions);
    const ids = examPackage.questionRefs.map((r) => r.questionId);
    const questionList = await this.listQuestionsByIds(ids);
    const qMap = new Map(questionList.map((q) => [q.id, q]));

    const questions: Array<{ questionNumber: number; question: QuestionRecord }> = [];
    for (const ref of examPackage.questionRefs) {
      const q = qMap.get(ref.questionId);
      if (q) {
        questions.push({ questionNumber: ref.questionNumber, question: q });
      }
    }

    return { examPackage, questions };
  }

  async listQuestionsByIds(ids: string[]): Promise<QuestionRecord[]> {
    if (ids.length === 0) return [];
    const rows = await this.invoke<Row[]>('listQuestionsByIds', { questionIds: ids });
    const byId = new Map(rows.map((r) => [String(r.id), this.mapQuestion(r)]));
    return ids.map((id) => byId.get(id)).filter((q): q is QuestionRecord => Boolean(q));
  }

  async findActiveAttempt(
    userId: string,
    packageId: string
  ): Promise<ExamAttemptRecord | null> {
    const row = await this.invoke<Row | null>('findActiveAttempt', { userId, packageId });
    return row ? this.mapAttempt(row) : null;
  }

  async listAttemptsByUser(userId: string): Promise<ExamAttemptRecord[]> {
    const rows = await this.invoke<Row[]>('listAttemptsByUser', { userId });
    return rows.map((r) => this.mapAttempt(r));
  }

  async createAttempt(input: {
    userId: string;
    packageId: string;
    regulationId: string;
    appliedTrack: ApplicantTrack;
    durationMinutes: number;
    startedAt: string;
    serverEndTime: string;
  }): Promise<ExamAttemptRecord> {
    const row = await this.invoke<Row>('createAttempt', input);
    return this.mapAttempt(row);
  }

  async getAttemptById(attemptId: string): Promise<ExamAttemptRecord | null> {
    const row = await this.invoke<Row | null>('getAttemptById', { attemptId });
    return row ? this.mapAttempt(row) : null;
  }

  async getDraftAnswers(attemptId: string): Promise<DraftAnswer[]> {
    const rows = await this.invoke<Row[]>('listDraftAnswers', { attemptId });
    return rows.map((r) => ({
      questionId: String(r.question_id),
      questionNumber: Number(r.question_number),
      option: (r.selected_option as OptionKey | null) ?? null,
      isDoubtful: Boolean(r.is_doubtful),
      timeSpentSec: Number(r.time_spent_sec ?? 0),
      updatedAt: new Date(String(r.updated_at)).toISOString(),
    }));
  }

  async upsertDraftAnswer(attemptId: string, draft: DraftAnswer): Promise<void> {
    await this.invoke('upsertDraftAnswer', {
      attemptId,
      questionId: draft.questionId,
      questionNumber: draft.questionNumber,
      option: draft.option,
      isDoubtful: draft.isDoubtful,
      timeSpentSec: draft.timeSpentSec,
      updatedAt: draft.updatedAt,
    });
  }

  async completeAttempt(input: {
    attemptId: string;
    submittedAt: string;
    scoreTwk: number;
    scoreTiu: number;
    scoreTkp: number;
    totalScore: number;
    isPassedTwk: boolean;
    isPassedTiu: boolean;
    isPassedTkp: boolean;
    isPassedPg: boolean;
    answeredCount: number;
    totalTimeSpentSec: number;
    gradedAnswers: GradedAnswerRecord[];
  }): Promise<ExamAttemptRecord> {
    const row = await this.invoke<Row>('completeAttempt', input);
    return this.mapAttempt(row);
  }

  async getAttemptAnswers(attemptId: string): Promise<GradedAnswerRecord[]> {
    const rows = await this.invoke<Row[]>('listAnswersByAttempt', { attemptId });
    return rows.map((r) => ({
      questionId: String(r.question_id),
      questionNumber: Number(r.question_number),
      selectedOption: (r.selected_option as OptionKey | null) ?? null,
      isDoubtful: Boolean(r.is_doubtful),
      timeSpentSec: Number(r.time_spent_sec ?? 0),
      awardedScore: Number(r.awarded_score ?? 0),
      isCorrect:
        r.is_correct === null || r.is_correct === undefined
          ? null
          : Boolean(r.is_correct),
    }));
  }

  async searchFormations(query: FormationsQueryParams) {
    const rows = await this.invoke<Row[]>('listFormations');
    const mapped = rows.map((f) => this.mapFormation(f));
    const filtered = applyFormationFilterAndSort(mapped, query);
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    const offset = (page - 1) * limit;
    return {
      items: filtered.slice(offset, offset + limit),
      totalItems: filtered.length,
    };
  }

  async getFormationById(formationId: string): Promise<FormationRecord | null> {
    const rows = await this.invoke<Row[]>('listFormations');
    const match = rows.find((f) => String(f.id) === formationId);
    return match ? this.mapFormation(match) : null;
  }

  async getPinnedFormations(
    userId: string
  ): Promise<Array<{ pin: PinnedFormationRecord; formation: FormationRecord }>> {
    const rows = await this.invoke<Row[]>('listPinnedFormations', { userId });
    return rows
      .filter((r) => Boolean(r.formations))
      .map((r) => ({
        pin: {
          id: String(r.id),
          userId: String(r.user_id),
          formationId: String(r.formation_id),
          isPrimary: Boolean(r.is_primary),
          slotOrder: Number(r.slot_order) as 1 | 2 | 3,
          createdAt: new Date(String(r.created_at)).toISOString(),
        },
        formation: this.mapFormation(r.formations as Row),
      }));
  }

  async pinFormation(
    userId: string,
    formationId: string,
    isPrimary: boolean
  ): Promise<Array<{ pin: PinnedFormationRecord; formation: FormationRecord }>> {
    const current = await this.getPinnedFormations(userId);
    const nextPins = buildUpdatedPinnedList(
      current.map((c) => c.pin),
      userId,
      formationId,
      isPrimary,
      () => randomUUID()
    );
    const rows = await this.invoke<Row[]>('replacePinnedFormations', {
      userId,
      pins: nextPins,
    });
    return rows
      .filter((r) => Boolean(r.formations))
      .map((r) => ({
        pin: {
          id: String(r.id),
          userId: String(r.user_id),
          formationId: String(r.formation_id),
          isPrimary: Boolean(r.is_primary),
          slotOrder: Number(r.slot_order) as 1 | 2 | 3,
          createdAt: new Date(String(r.created_at)).toISOString(),
        },
        formation: this.mapFormation(r.formations as Row),
      }));
  }

  async unpinFormation(
    userId: string,
    formationId: string
  ): Promise<Array<{ pin: PinnedFormationRecord; formation: FormationRecord }>> {
    const current = await this.getPinnedFormations(userId);
    const remaining = current
      .map((c) => c.pin)
      .filter((p) => p.formationId !== formationId)
      .sort((a, b) => a.slotOrder - b.slotOrder)
      .map((p, idx) => ({
        ...p,
        slotOrder: (idx + 1) as 1 | 2 | 3,
        isPrimary: idx === 0,
      }));
    const rows = await this.invoke<Row[]>('replacePinnedFormations', {
      userId,
      pins: remaining,
    });
    return rows
      .filter((r) => Boolean(r.formations))
      .map((r) => ({
        pin: {
          id: String(r.id),
          userId: String(r.user_id),
          formationId: String(r.formation_id),
          isPrimary: Boolean(r.is_primary),
          slotOrder: Number(r.slot_order) as 1 | 2 | 3,
          createdAt: new Date(String(r.created_at)).toISOString(),
        },
        formation: this.mapFormation(r.formations as Row),
      }));
  }

  async getRankingSnapshots(
    packageId: string,
    formationIds: string[]
  ): Promise<SeedRankingSnapshot[]> {
    const rows = await this.invoke<Row[]>('listRankingSnapshots', { packageId });
    return rows
      .filter((s) => formationIds.includes(String(s.formation_id)))
      .map((s) => {
        const medianScore = Number(s.median_score ?? 370);
        const p90Score = Number(s.p90_score ?? 430);
        const fId = String(s.formation_id);
        return {
          packageId: String(s.package_id),
          formationId: fId,
          participantCount: Number(s.participant_count ?? 100),
          skbCutoffRank: Number(s.skb_cutoff_rank ?? 30),
          skbCutoffScore: Number(s.skb_cutoff_score ?? 400),
          medianScore,
          p90Score,
          sampleCompetitorScores: deriveCompetitorScores(
            String(s.package_id),
            fId,
            medianScore,
            p90Score
          ),
        };
      });
  }

  async getTopicQuestionCounts(): Promise<{
    countsByTopicId: Record<string, number>;
  }> {
    const res = await this.invoke<{
      topics: Row[];
      countsByTopicId: Record<string, number>;
    }>('listTopicQuestionCounts');
    return { countsByTopicId: res.countsByTopicId ?? {} };
  }

  async listDrillingQuestionPool(
    topicIds: string[]
  ): Promise<DrillingPoolQuestionMeta[]> {
    if (topicIds.length === 0) return [];
    const rows = await this.invoke<Row[]>('listDrillingPoolMeta', { topicIds });
    return rows.map((r) => ({
      id: String(r.id),
      topicId: String(r.topic_id),
      category: r.category as TestCategory,
      subTopicTag: String(r.sub_topic_tag),
      difficulty: Number(r.difficulty ?? 2),
    }));
  }

  async listDrillingSessionRefs(
    userId: string,
    limit = 30
  ): Promise<DrillingSessionRefRecord[]> {
    const rows = await this.invoke<Row[]>('listDrillingSessionRefs', {
      userId,
      limit,
    });
    return rows.map((r) => ({
      id: String(r.id),
      questionRefs: Array.isArray(r.question_refs)
        ? (r.question_refs as DrillingSessionQuestionRef[])
        : [],
      createdAt: r.created_at
        ? String(r.created_at)
        : r.started_at
        ? String(r.started_at)
        : undefined,
    }));
  }

  async createDrillingSessionRecord(input: {
    id: string;
    userId: string;
    title: string;
    categories: TestCategory[];
    selectedTopicSlugs: string[];
    timingMode: DrillingTimingMode;
    durationMinutes: number;
    perQuestionSeconds: number;
    questionRefs: DrillingSessionQuestionRef[];
    startedAt: string;
    serverEndTime: string;
  }): Promise<StoredDrillingSession> {
    const row = await this.invoke<Row>('createDrillingSession', input);
    return this.mapDrillingSession(row);
  }

  async getActiveDrillingSessionRecord(
    userId: string
  ): Promise<StoredDrillingSession | null> {
    const row = await this.invoke<Row | null>('getActiveDrillingSession', { userId });
    return row ? this.mapDrillingSession(row) : null;
  }

  async getDrillingSessionRecordById(
    sessionId: string
  ): Promise<StoredDrillingSession | null> {
    const row = await this.invoke<Row | null>('getDrillingSessionById', { sessionId });
    return row ? this.mapDrillingSession(row) : null;
  }

  async syncDrillingDraftRecord(
    sessionId: string,
    draft: DraftAnswer,
    currentIndex?: number
  ): Promise<void> {
    await this.invoke('syncDrillingDraft', { sessionId, draft, currentIndex });
  }

  async updateDrillingIndexRecord(
    sessionId: string,
    currentIndex: number
  ): Promise<void> {
    await this.invoke('updateDrillingIndex', { sessionId, currentIndex });
  }

  async abandonDrillingSessionRecord(sessionId: string): Promise<void> {
    await this.invoke('abandonDrillingSession', { sessionId });
  }

  async completeDrillingSessionRecord(input: {
    sessionId: string;
    submittedAt: string;
    draftsJson: Record<string, DraftAnswer>;
    gradedSummary: DrillingGradedSummary;
  }): Promise<StoredDrillingSession> {
    const row = await this.invoke<Row>('completeDrillingSession', input);
    return this.mapDrillingSession(row);
  }

  async listDrillingHistoryRecords(userId: string): Promise<DrillingHistoryItem[]> {
    const rows = await this.invoke<Row[]>('listDrillingHistory', { userId });
    return rows.map((r) => {
      const summary = (r.graded_summary as DrillingGradedSummary | null) ?? null;
      return {
        sessionId: String(r.id),
        title: String(r.title),
        categories: Array.isArray(r.categories) ? (r.categories as TestCategory[]) : [],
        selectedTopicSlugs: Array.isArray(r.selected_topic_slugs)
          ? (r.selected_topic_slugs as string[])
          : [],
        timingMode: r.timing_mode as DrillingTimingMode,
        durationMinutes: Number(r.duration_minutes),
        perQuestionSeconds: Number(r.per_question_seconds),
        status: 'SUBMITTED',
        startedAt: new Date(String(r.started_at)).toISOString(),
        submittedAt: r.submitted_at
          ? new Date(String(r.submitted_at)).toISOString()
          : null,
        totalQuestions: summary?.totalQuestions ?? 0,
        answeredCount: summary?.answeredCount ?? 0,
        obtainedScore: summary?.obtainedScore ?? 0,
        maxScore: summary?.maxScore ?? 0,
        accuracyPercent: summary?.accuracyPercent ?? 0,
        avgSecPerQuestion: summary?.avgSecPerQuestion ?? 0,
      };
    });
  }

  private mapEdgeEntitlement(row: Row, fallbackUserId = ''): UserEntitlementRecord {
    return {
      userId: String(row.user_id ?? row.tx_user_id ?? fallbackUserId),
      hasAllAccess: Boolean(row.has_all_access),
      tryoutQuota: Number(row.tryout_quota ?? 0),
      drillingQuota: Number(row.drilling_quota ?? 0),
      hasUnlimitedDrilling: Boolean(row.has_unlimited_drilling),
      unlockedPackageIds: Array.isArray(row.unlocked_package_ids)
        ? (row.unlocked_package_ids as string[])
        : [],
      updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : undefined,
    };
  }

  private mapEdgeTransaction(row: Row): TransactionRecord {
    return {
      id: String(row.id),
      orderId: String(row.order_id),
      userId: String(row.user_id),
      packageCode: String(row.package_code) as PackageBillingCode,
      quotaGranted: Number(row.quota_granted ?? 0),
      drillingQuotaGranted: Number(row.drilling_quota_granted ?? 0),
      grantUnlimitedDrilling: Boolean(row.grant_unlimited_drilling),
      grantAllAccess: Boolean(row.grant_all_access),
      amount: Number(row.amount ?? 0),
      status: String(row.status) as TransactionRecord['status'],
      paymentMethod: String(row.payment_method ?? 'qris_static_sim'),
      paymentPayload: (row.payment_payload as Record<string, unknown>) ?? {},
      paidAt: row.paid_at ? new Date(String(row.paid_at)).toISOString() : null,
      createdAt: row.created_at
        ? new Date(String(row.created_at)).toISOString()
        : new Date().toISOString(),
    };
  }

  async getUserEntitlement(userId: string): Promise<UserEntitlementRecord> {
    const row = await this.invoke<Row>('getUserEntitlement', { userId });
    return this.mapEdgeEntitlement(row, userId);
  }

  async claimTryoutPackageQuota(userId: string, packageId: string) {
    const row = await this.invoke<Row>('claimTryoutPackageQuota', {
      userId,
      packageId,
    });
    return {
      unlocked: Boolean(row.unlocked),
      consumedQuota: Boolean(row.consumed_quota),
      entitlement: this.mapEdgeEntitlement(row, userId),
    };
  }

  async consumeDrillingQuota(userId: string) {
    const row = await this.invoke<Row>('consumeDrillingQuota', { userId });
    return {
      allowed: Boolean(row.allowed),
      consumedQuota: Boolean(row.consumed_quota),
      entitlement: this.mapEdgeEntitlement(row, userId),
    };
  }

  async createTransactionRecord(input: {
    id: string;
    orderId: string;
    userId: string;
    packageCode: PackageBillingCode;
    quotaGranted: number;
    drillingQuotaGranted: number;
    grantUnlimitedDrilling: boolean;
    grantAllAccess: boolean;
    amount: number;
    paymentMethod: string;
    paymentPayload: Record<string, unknown>;
  }): Promise<TransactionRecord> {
    const row = await this.invoke<Row>('createTransactionRecord', input);
    return this.mapEdgeTransaction(row);
  }

  async listUserTransactions(userId: string, limit = 20): Promise<TransactionRecord[]> {
    const rows = await this.invoke<Row[]>('listUserTransactions', { userId, limit });
    return rows.map((r) => this.mapEdgeTransaction(r));
  }

  async getTransactionByOrderId(orderId: string): Promise<TransactionRecord | null> {
    const row = await this.invoke<Row | null>('getTransactionByOrderId', { orderId });
    return row ? this.mapEdgeTransaction(row) : null;
  }

  async markTransactionPaidAndGrant(
    orderId: string,
    paymentPayload: Record<string, unknown> = {}
  ) {
    const res = await this.invoke<{ rpcRow: Row; transaction: Row }>(
      'markTransactionPaidAndGrant',
      { orderId, paymentPayload }
    );
    const transaction = this.mapEdgeTransaction(res.transaction);
    return {
      transaction,
      entitlement: this.mapEdgeEntitlement(res.rpcRow, transaction.userId),
      newlyPaid: Boolean(res.rpcRow.newly_paid),
    };
  }

  async updateTransactionStatus(input: {
    orderId: string;
    status: 'failed' | 'expired';
    paymentPayload?: Record<string, unknown>;
  }) {
    const res = await this.invoke<{ transaction: Row; entitlement: Row | null }>(
      'updateTransactionStatus',
      input
    );
    const transaction = this.mapEdgeTransaction(res.transaction);
    const entitlement = res.entitlement
      ? this.mapEdgeEntitlement(res.entitlement, transaction.userId)
      : {
          userId: transaction.userId,
          hasAllAccess: false,
          tryoutQuota: 0,
          drillingQuota: 0,
          hasUnlimitedDrilling: false,
          unlockedPackageIds: [],
        };
    return { transaction, entitlement };
  }
}
