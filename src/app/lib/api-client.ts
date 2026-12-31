import {
  BILLING_BY_CODE,
  BILLING_CATALOG,
  buildFullAccessEntitlement,
  buildQrisPayloadString,
  GOPAY_MERCHANT_QRIS_META,
  GOPAY_MERCHANT_STATIC_QRIS,
  isFullAccessEmail,
} from "@api/_lib/billing-catalog";
import {
  buildAnalyticsPayload,
  evaluatePassingGrade,
  gradeExamAnswers,
  NETWORK_GRACE_MS,
} from "@api/_lib/scoring";
import {
  getActiveScopeUser,
  getScopedStorageKey,
  notifyUnauthorized,
} from "@/app/lib/auth-scope";
import {
  getClientRuntimeEnv,
  sanitizeQuestions,
} from "@/app/lib/exam-helpers";
import {
  ALL_DRILLING_QUESTIONS,
  ALL_SEED_QUESTIONS,
  DEFAULT_AKBAR_PACKAGE_ID,
  DEFAULT_MANDIRI_PACKAGE_ID,
  getDefaultTrackLabel,
  SEED_FORMATIONS,
  SEED_MATERIALS,
  SEED_PACKAGES,
  SEED_PINNED_FORMATIONS,
  SEED_RANKING_SNAPSHOTS,
  SEED_REGULATIONS,
  SEED_TOPICS,
  SEED_TRYOUT_BUNDLES,
  SEED_USERS,
  type TryoutBundleSeries,
} from "@/data/seed-data";
import type {
  AnalyticsResponse,
  AnswerReviewFilter,
  CreateTransactionRequest,
  CreateTransactionResponse,
  EntitlementsResponse,
  FormationsQueryParams,
  FormationsResponse,
  PaymentWebhookRequest,
  PaymentWebhookResponse,
  PinFormationRequest,
  PinFormationResponse,
  RegulationsResponse,
  StartExamRequest,
  StartExamResponse,
  SubmitExamRequest,
  SubmitExamResponse,
  SyncAnswerRequest,
  SyncAnswerResponse,
  UnlockPackageRequest,
  UnlockPackageResponse,
  UpdateProfileTrackRequest,
  UpdateProfileTrackResponse,
} from "@/types/api";
import type {
  ApplicantTrack,
  BundleSeriesId,
  DraftAnswer,
  ExamAttemptRecord,
  ExamPackageRecord,
  FormationRecord,
  GradedAnswerRecord,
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
} from "@/types/domain";

const LOCAL_DB_KEY = "sahabat_cpns_local_db_v6";
export const DEMO_ANALYTICS_ATTEMPT_ID = "attempt-baseline-2026";

export interface MaterialsResponse {
  topics: LearningTopicRecord[];
  materials: LearningMaterialRecord[];
}

export interface LocalAttemptSummary {
  id: string;
  packageId: string;
  packageTitle: string;
  mode: TryoutMode;
  bundleId: BundleSeriesId | null;
  partNumber: number | null;
  status: ExamAttemptRecord["status"];
  appliedTrack: ApplicantTrack;
  durationMinutes: number;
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
  submittedAt: string | null;
  startedAt: string;
}

export type LearningAnalyticsFilter = "ALL" | BundleSeriesId;

export interface SubtestPerformanceSummary {
  category: TestCategory;
  name: string;
  accuracyPercent: number;
  inaccuracyPercent: number;
  correctCount: number;
  totalQuestions: number;
  averageScore: number;
  maxSubtestScore: number;
  passingGrade: number | null;
  sessionCount: number;
}

export interface LearningAnalyticsOverview {
  filter: LearningAnalyticsFilter;
  totalPackagesInScope: number;
  completedPackagesCount: number;
  completedSessionsCount: number;
  lastWorkedAt: string | null;
  highestScore: number;
  averageScore: number;
  trendDeltaPercent: number | null;
  overallAccuracyPercent: number;
  totalQuestionsInSessions: number;
  answeredQuestionsCount: number;
  unansweredQuestionsCount: number;
  correctQuestionsCount: number;
  wrongQuestionsCount: number;
  totalStudyTimeSec: number;
  strongestSubtest: SubtestPerformanceSummary | null;
  weakestSubtest: SubtestPerformanceSummary | null;
  subtests: SubtestPerformanceSummary[];
  trendPoints: Array<{
    attemptId: string;
    dateLabel: string;
    shortTitle: string;
    totalScore: number;
    isHighest: boolean;
  }>;
  recentSessions: Array<{
    attemptId: string;
    packageId: string;
    packageTitle: string;
    submittedAt: string;
    totalQuestions: number;
    totalScore: number;
    accuracyPercent: number;
    timeSpentMinutes: number;
    isPassedPg: boolean;
  }>;
}

interface LocalDbState {
  user: UserProfileRecord;
  attempts: ExamAttemptRecord[];
  answersByAttemptId: Record<string, GradedAnswerRecord[]>;
  draftsByAttemptId: Record<string, Record<string, DraftAnswer>>;
  pinnedFormations: PinnedFormationRecord[];
  entitlement?: UserEntitlementRecord;
  transactions?: TransactionRecord[];
}

function resolveOrderedQuestions(
  packageId: string
): Array<{ questionNumber: number; question: QuestionRecord }> {
  const pkg = SEED_PACKAGES.find((p) => p.id === packageId) ?? SEED_PACKAGES[0]!;
  const byId = new Map(ALL_SEED_QUESTIONS.map((q) => [q.id, q]));
  return pkg.questionRefs
    .map((ref) => {
      const q = byId.get(ref.questionId);
      return q ? { questionNumber: ref.questionNumber, question: q } : null;
    })
    .filter(
      (
        item
      ): item is { questionNumber: number; question: QuestionRecord } =>
        item !== null
    );
}

function buildBaselineSeedAttempt(user: UserProfileRecord): {
  attempt: ExamAttemptRecord;
  answers: GradedAnswerRecord[];
} {
  const orderedQuestions = resolveOrderedQuestions(DEFAULT_MANDIRI_PACKAGE_ID);
  const reg =
    SEED_REGULATIONS.find((r) => r.track === user.selectedTrack) ??
    SEED_REGULATIONS[0]!;

  const optionCycle: OptionKey[] = ["A", "B", "C", "D", "E"];
  const drafts: DraftAnswer[] = [];
  const nowIso = new Date().toISOString();

  orderedQuestions.forEach(({ questionNumber, question }, idx) => {
    const topicMod = idx % 7;
    let selectedOption: OptionKey | null = null;
    let isDoubtful = false;
    let timeSpentSec = 42 + ((idx * 17) % 38);

    // Deliberately include 5 slow questions so Top 5 Time Breakdown is rich & informative
    if (idx === 14) timeSpentSec = 148;
    else if (idx === 33) timeSpentSec = 132;
    else if (idx === 44) timeSpentSec = 124;
    else if (idx === 58) timeSpentSec = 112;
    else if (idx === 81) timeSpentSec = 98;

    // Leave 4 items unanswered for filter coverage
    if (idx === 22 || idx === 52 || idx === 63 || idx === 97) {
      selectedOption = null;
    } else if (question.category === "TKP") {
      const sortedOpts = [...question.options].sort(
        (a, b) => b.scoreWeight - a.scoreWeight
      );
      if (topicMod <= 3) {
        selectedOption = sortedOpts[0]?.optionKey ?? "A";
      } else {
        selectedOption =
          sortedOpts[idx % 3 === 0 ? 2 : 1]?.optionKey ?? "B";
      }
      isDoubtful = idx === 72 || idx === 94;
    } else {
      const isWeakTopic =
        question.topicSlug.includes("integritas") ||
        question.topicSlug.includes("silogisme") ||
        question.topicSlug.includes("figural");
      const shouldCorrect = isWeakTopic ? idx % 2 === 0 : topicMod !== 0;

      const correctOpt = question.options.find((opt) => opt.isCorrect);
      if (shouldCorrect && correctOpt) {
        selectedOption = correctOpt.optionKey;
      } else {
        const wrongOpt =
          question.options.find((opt) => !opt.isCorrect) ?? question.options[0];
        selectedOption =
          wrongOpt?.optionKey ?? optionCycle[idx % optionCycle.length]!;
        isDoubtful = idx % 9 === 0;
      }
    }

    drafts.push({
      questionId: question.id,
      questionNumber,
      option: selectedOption,
      isDoubtful,
      timeSpentSec,
      updatedAt: nowIso,
    });
  });

  const startedAt = new Date(Date.now() - 108 * 60 * 1000).toISOString();
  const submittedAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const serverEndTime = new Date(
    new Date(startedAt).getTime() + reg.durationMinutes * 60 * 1000
  ).toISOString();

  const graded = gradeExamAnswers(orderedQuestions, drafts);
  const pgResult = evaluatePassingGrade(
    {
      scoreTwk: graded.scoreTwk,
      scoreTiu: graded.scoreTiu,
      scoreTkp: graded.scoreTkp,
      totalScore: graded.totalScore,
    },
    reg
  );

  const attempt: ExamAttemptRecord = {
    id: DEMO_ANALYTICS_ATTEMPT_ID,
    userId: user.id,
    packageId: DEFAULT_MANDIRI_PACKAGE_ID,
    regulationId: reg.id,
    appliedTrack: user.selectedTrack,
    status: "SUBMITTED",
    durationMinutes: reg.durationMinutes,
    startedAt,
    serverEndTime,
    submittedAt,
    scoreTwk: graded.scoreTwk,
    scoreTiu: graded.scoreTiu,
    scoreTkp: graded.scoreTkp,
    totalScore: graded.totalScore,
    isPassedTwk: pgResult.isPassedTwk,
    isPassedTiu: pgResult.isPassedTiu,
    isPassedTkp: pgResult.isPassedTkp,
    isPassedPg: pgResult.isPassedPg,
    answeredCount: graded.answeredCount,
    totalTimeSpentSec: graded.totalTimeSpentSec,
  };

  return { attempt, answers: graded.gradedAnswers };
}

function buildDiagnosticSeedAttempt(params: {
  user: UserProfileRecord;
  attemptId: string;
  packageId: string;
  daysAgo: number;
  twkSkipMod: number;
  tiuSkipMod: number;
  tkpOptimalCutoff: number;
}): {
  attempt: ExamAttemptRecord;
  answers: GradedAnswerRecord[];
} {
  const { user, attemptId, packageId, daysAgo, twkSkipMod, tiuSkipMod, tkpOptimalCutoff } =
    params;
  const orderedQuestions = resolveOrderedQuestions(packageId);
  const reg =
    SEED_REGULATIONS.find((r) => r.track === user.selectedTrack) ??
    SEED_REGULATIONS[0]!;

  const optionCycle: OptionKey[] = ["A", "B", "C", "D", "E"];
  const drafts: DraftAnswer[] = [];
  const endMs = Date.now() - daysAgo * 24 * 60 * 60 * 1000 - 10 * 60 * 1000;
  const startMs = endMs - 88 * 60 * 1000;
  const startedAt = new Date(startMs).toISOString();
  const submittedAt = new Date(endMs).toISOString();
  const serverEndTime = new Date(
    startMs + reg.durationMinutes * 60 * 1000
  ).toISOString();

  orderedQuestions.forEach(({ questionNumber, question }, idx) => {
    let selectedOption: OptionKey | null = null;
    const timeSpentSec = 38 + ((idx * 13) % 34);

    if (idx === 19 || idx === 57 || idx === 99) {
      selectedOption = null;
    } else if (question.category === "TKP") {
      const sortedOpts = [...question.options].sort(
        (a, b) => b.scoreWeight - a.scoreWeight
      );
      selectedOption =
        idx % 5 < tkpOptimalCutoff
          ? (sortedOpts[0]?.optionKey ?? "A")
          : (sortedOpts[idx % 2 === 0 ? 1 : 2]?.optionKey ?? "B");
    } else if (question.category === "TWK") {
      const shouldCorrect = idx % twkSkipMod !== 0;
      selectedOption = shouldCorrect
        ? (question.options.find((opt) => opt.isCorrect)?.optionKey ?? "A")
        : (question.options.find((opt) => !opt.isCorrect)?.optionKey ??
          optionCycle[idx % optionCycle.length]!);
    } else {
      const shouldCorrect = idx % tiuSkipMod !== 0;
      selectedOption = shouldCorrect
        ? (question.options.find((opt) => opt.isCorrect)?.optionKey ?? "A")
        : (question.options.find((opt) => !opt.isCorrect)?.optionKey ??
          optionCycle[idx % optionCycle.length]!);
    }

    drafts.push({
      questionId: question.id,
      questionNumber,
      option: selectedOption,
      isDoubtful: false,
      timeSpentSec,
      updatedAt: submittedAt,
    });
  });

  const graded = gradeExamAnswers(orderedQuestions, drafts);
  const pgResult = evaluatePassingGrade(
    {
      scoreTwk: graded.scoreTwk,
      scoreTiu: graded.scoreTiu,
      scoreTkp: graded.scoreTkp,
      totalScore: graded.totalScore,
    },
    reg
  );

  return {
    attempt: {
      id: attemptId,
      userId: user.id,
      packageId,
      regulationId: reg.id,
      appliedTrack: user.selectedTrack,
      status: "SUBMITTED",
      durationMinutes: reg.durationMinutes,
      startedAt,
      serverEndTime,
      submittedAt,
      scoreTwk: graded.scoreTwk,
      scoreTiu: graded.scoreTiu,
      scoreTkp: graded.scoreTkp,
      totalScore: graded.totalScore,
      isPassedTwk: pgResult.isPassedTwk,
      isPassedTiu: pgResult.isPassedTiu,
      isPassedTkp: pgResult.isPassedTkp,
      isPassedPg: pgResult.isPassedPg,
      answeredCount: graded.answeredCount,
      totalTimeSpentSec: graded.totalTimeSpentSec,
    },
    answers: graded.gradedAnswers,
  };
}

function createInitialDb(): LocalDbState {
  const scopeUser = getActiveScopeUser();
  if (scopeUser && scopeUser.id !== SEED_USERS[0]!.id) {
    return {
      user: structuredClone(scopeUser),
      attempts: [],
      answersByAttemptId: {},
      draftsByAttemptId: {},
      pinnedFormations: [],
    };
  }

  const seedUser = structuredClone(scopeUser ?? SEED_USERS[0]!);
  const baselinePart1 = buildBaselineSeedAttempt(seedUser);
  const part2Package = SEED_PACKAGES.find((p) => p.partNumber === 2);
  const part4Package = SEED_PACKAGES.find((p) => p.partNumber === 4);

  const extraSeeds: Array<{
    attempt: ExamAttemptRecord;
    answers: GradedAnswerRecord[];
  }> = [];

  if (part2Package) {
    extraSeeds.push(
      buildDiagnosticSeedAttempt({
        user: seedUser,
        attemptId: "attempt-part2-seed-2026",
        packageId: part2Package.id,
        daysAgo: 3,
        twkSkipMod: 3,
        tiuSkipMod: 3,
        tkpOptimalCutoff: 2,
      })
    );
  }
  if (part4Package) {
    extraSeeds.push(
      buildDiagnosticSeedAttempt({
        user: seedUser,
        attemptId: "attempt-part4-seed-2026",
        packageId: part4Package.id,
        daysAgo: 1,
        twkSkipMod: 4,
        tiuSkipMod: 4,
        tkpOptimalCutoff: 3,
      })
    );
  }

  const allSeeds = [...extraSeeds, baselinePart1];
  const answersByAttemptId: Record<string, GradedAnswerRecord[]> = {};
  for (const s of allSeeds) {
    answersByAttemptId[s.attempt.id] = s.answers;
  }

  return {
    user: seedUser,
    attempts: allSeeds.map((s) => s.attempt),
    answersByAttemptId,
    draftsByAttemptId: {},
    pinnedFormations: structuredClone(SEED_PINNED_FORMATIONS),
  };
}

function loadLocalDb(): LocalDbState {
  const storageKey = getScopedStorageKey(LOCAL_DB_KEY);
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      const fresh = createInitialDb();
      saveLocalDb(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<LocalDbState>;
    if (!parsed.user || !Array.isArray(parsed.attempts)) {
      const fresh = createInitialDb();
      saveLocalDb(fresh);
      return fresh;
    }
    const scopeUser = getActiveScopeUser();
    const effectiveUser =
      scopeUser && parsed.user.id === scopeUser.id
        ? { ...parsed.user, ...scopeUser }
        : scopeUser ?? parsed.user;
    return {
      user: effectiveUser,
      attempts: parsed.attempts,
      answersByAttemptId: parsed.answersByAttemptId ?? {},
      draftsByAttemptId: parsed.draftsByAttemptId ?? {},
      pinnedFormations: Array.isArray(parsed.pinnedFormations)
        ? parsed.pinnedFormations
        : effectiveUser.id === SEED_USERS[0]!.id
          ? structuredClone(SEED_PINNED_FORMATIONS)
          : [],
    };
  } catch {
    return createInitialDb();
  }
}

function saveLocalDb(db: LocalDbState) {
  try {
    window.localStorage.setItem(
      getScopedStorageKey(LOCAL_DB_KEY),
      JSON.stringify(db)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function createDefaultLocalEntitlement(
  userId: string,
  userEmail?: string | null
): UserEntitlementRecord {
  if (isFullAccessEmail(userEmail)) {
    return buildFullAccessEntitlement(
      userId,
      SEED_PACKAGES.map((p) => p.id)
    );
  }
  const isSeedUser = userId === SEED_USERS[0]!.id;
  return {
    userId,
    hasAllAccess: false,
    tryoutQuota: 0,
    drillingQuota: isSeedUser ? 12 : 0,
    hasUnlimitedDrilling: false,
    unlockedPackageIds: [],
    updatedAt: new Date().toISOString(),
  };
}

function getLocalEntitlementFromDb(db: LocalDbState): UserEntitlementRecord {
  if (isFullAccessEmail(db.user.email)) {
    const full = buildFullAccessEntitlement(
      db.user.id,
      SEED_PACKAGES.map((p) => p.id)
    );
    db.entitlement = full;
    return {
      ...full,
      unlockedPackageIds: full.unlockedPackageIds.slice(),
    };
  }
  if (!db.entitlement || db.entitlement.userId !== db.user.id) {
    db.entitlement = createDefaultLocalEntitlement(db.user.id, db.user.email);
  }
  return {
    ...db.entitlement,
    unlockedPackageIds: db.entitlement.unlockedPackageIds.slice(),
  };
}

export function isPackageUnlockedForUser(
  pkg: Pick<ExamPackageRecord, "id" | "code" | "isFree">,
  entitlement?: UserEntitlementRecord | null
): boolean {
  if (pkg.isFree || pkg.code === "SKD-2026-PART-01") return true;
  if (!entitlement) return false;
  return (
    entitlement.hasAllAccess ||
    entitlement.unlockedPackageIds.includes(pkg.id)
  );
}

export function mapTierToBillingCode(
  tierId?: string,
  isAllAccess?: boolean
): PackageBillingCode {
  if (isAllAccess) return "ALL_ACCESS";
  switch (tierId) {
    case "bundling-3":
      return "BUNDLING_3";
    case "bundling-6":
      return "BUNDLING_6";
    case "bundling-12":
      return "BUNDLING_12";
    case "all-access":
      return "ALL_ACCESS";
    case "satuan-1":
    default:
      return "SATUAN_1";
  }
}

export class ApiClientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

export async function requestApiJson<T>(
  input: string,
  init?: RequestInit,
  timeoutMs = 9000
): Promise<T | null> {
  if (
    typeof window !== "undefined" &&
    window.location?.hostname?.endsWith(".github.io")
  ) {
    return null;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(input, {
      ...init,
      credentials: "same-origin",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    window.clearTimeout(timer);
    return null;
  }
  window.clearTimeout(timer);

  if (res.status === 401 && !input.startsWith("/api/auth")) {
    notifyUnauthorized();
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return null;
  }

  const json = (await res.json()) as
    | { error?: { code?: string; message?: string; details?: unknown } }
    | T;

  if (!res.ok) {
    const errObj =
      json && typeof json === "object" && "error" in json ? json.error : undefined;
    throw new ApiClientError(
      res.status,
      errObj?.code ?? "INTERNAL_ERROR",
      errObj?.message ?? `Permintaan gagal (${res.status})`,
      errObj?.details
    );
  }

  return json as T;
}

export async function tryApiFetch<T>(
  input: string,
  init?: RequestInit,
  timeoutMs = 9000
): Promise<T | null> {
  if (
    typeof window !== "undefined" &&
    window.location?.hostname?.endsWith(".github.io")
  ) {
    return null;
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(input, {
      ...init,
      credentials: "same-origin",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    window.clearTimeout(timer);
    if (res.status === 401 && !input.startsWith("/api/auth")) {
      notifyUnauthorized();
      return null;
    }
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return null;
    }
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

let persistentApiPromise: Promise<boolean> | null = null;
let cachedRemotePackages: ExamPackageRecord[] | null = null;

export async function hasPersistentApi(): Promise<boolean> {
  if (
    typeof window !== "undefined" &&
    window.location?.hostname?.endsWith(".github.io")
  ) {
    return false;
  }
  if (!persistentApiPromise) {
    persistentApiPromise = (async () => {
      const health = await tryApiFetch<{ databaseMode?: string }>(
        "/api/health",
        undefined,
        3000
      );
      return (
        health?.databaseMode === "postgres" ||
        health?.databaseMode === "supabase"
      );
    })();
  }
  return persistentApiPromise;
}

export function resetApiClientCacheForTests(): void {
  persistentApiPromise = null;
  cachedRemotePackages = null;
}

export async function fetchRegulations(): Promise<RegulationsResponse> {
  const remote = await tryApiFetch<RegulationsResponse>("/api/regulations");
  if (remote) return remote;
  return {
    fiscalYear: 2026,
    regulations: SEED_REGULATIONS,
  };
}

export async function fetchProfile(): Promise<
  UserProfileRecord & { activeTrackLabel: string }
> {
  if (await hasPersistentApi()) {
    const remote = await tryApiFetch<{
      user: UserProfileRecord;
      appliedRegulation: { label: string };
    }>("/api/profile/track");
    if (remote?.user) {
      const db = loadLocalDb();
      db.user = remote.user;
      saveLocalDb(db);
      return {
        ...remote.user,
        activeTrackLabel:
          remote.appliedRegulation?.label ??
          getDefaultTrackLabel(remote.user.selectedTrack),
      };
    }
  }

  const db = loadLocalDb();
  return {
    ...db.user,
    activeTrackLabel: getDefaultTrackLabel(db.user.selectedTrack),
  };
}

export async function updateProfileTrack(
  payload: UpdateProfileTrackRequest
): Promise<UpdateProfileTrackResponse> {
  const remote = (await hasPersistentApi())
    ? await tryApiFetch<UpdateProfileTrackResponse>("/api/profile/track", {
        method: "PATCH",
        body: JSON.stringify(payload),
      })
    : null;

  const db = loadLocalDb();
  const reg =
    SEED_REGULATIONS.find((r) => r.track === payload.selectedTrack) ??
    SEED_REGULATIONS[0]!;

  db.user = {
    ...db.user,
    selectedTrack: payload.selectedTrack,
    educationLevel:
      payload.educationLevel !== undefined
        ? payload.educationLevel
        : db.user.educationLevel,
    major: payload.major !== undefined ? payload.major : db.user.major,
    onboardingCompleted: true,
  };
  saveLocalDb(db);

  if (remote) return remote;

  return {
    userId: db.user.id,
    selectedTrack: db.user.selectedTrack,
    appliedRegulation: reg,
    onboardingCompleted: true,
  };
}

export async function fetchMaterials(params?: {
  category?: TestCategory | "ALL";
  search?: string;
}): Promise<MaterialsResponse> {
  const query = new URLSearchParams();
  if (params?.category && params.category !== "ALL") {
    query.set("category", params.category);
  }
  const qs = query.toString();
  const remote = await tryApiFetch<MaterialsResponse>(
    `/api/materials${qs ? `?${qs}` : ""}`
  );

  const sourceTopics = remote?.topics ?? SEED_TOPICS;
  const sourceMaterials = remote?.materials ?? SEED_MATERIALS;

  const categoryFilter =
    params?.category && params.category !== "ALL" ? params.category : null;
  const searchTerm = params?.search?.trim().toLowerCase() ?? "";

  const filteredTopics = sourceTopics.filter((t) =>
    categoryFilter ? t.category === categoryFilter : true
  );

  const db = loadLocalDb();
  const isRemote = await hasPersistentApi();
  const localHasAllAccess = Boolean(db.entitlement?.hasAllAccess);

  const filteredMaterials = sourceMaterials
    .filter((mat) => {
      if (categoryFilter && mat.category !== categoryFilter) return false;
      if (searchTerm) {
        const hay =
          `${mat.title} ${mat.summary} ${mat.topicSlug} ${mat.cheatsheetMarkdown}`.toLowerCase();
        if (!hay.includes(searchTerm)) return false;
      }
      return true;
    })
    .map((mat) => {
      if (!remote && !isRemote && !localHasAllAccess && mat.category === "TIU") {
        return {
          ...mat,
          contentMarkdown: "",
          cheatsheetMarkdown: "",
          isLocked: true,
        };
      }
      return {
        ...mat,
        isLocked: Boolean(mat.isLocked),
      };
    });

  return {
    topics: filteredTopics,
    materials: filteredMaterials,
  };
}

export function getMiniQuizQuestionsByTopic(
  topicSlug: string
): QuestionRecord[] {
  const exact = ALL_DRILLING_QUESTIONS.filter((q) => q.topicSlug === topicSlug);
  if (exact.length > 0) return exact.slice(0, 6);
  return ALL_DRILLING_QUESTIONS.slice(0, 5);
}

export async function fetchPackages(): Promise<ExamPackageRecord[]> {
  if (cachedRemotePackages) return cachedRemotePackages;
  if (await hasPersistentApi()) {
    const remote = await tryApiFetch<{ packages: ExamPackageRecord[] }>(
      "/api/packages"
    );
    if (remote?.packages?.length) {
      cachedRemotePackages = remote.packages;
      return remote.packages;
    }
  }
  return SEED_PACKAGES;
}

export async function listAttempts(): Promise<LocalAttemptSummary[]> {
  const remoteAttempts = (await hasPersistentApi())
    ? await tryApiFetch<{ attempts: ExamAttemptRecord[] }>(
        "/api/packages?resource=attempts"
      )
    : null;
  const packages = cachedRemotePackages ?? SEED_PACKAGES;
  const db = loadLocalDb();

  const sourceAttempts: ExamAttemptRecord[] = remoteAttempts?.attempts
    ? (() => {
        const remoteIds = new Set(remoteAttempts.attempts.map((a) => a.id));
        const localExtras = db.attempts.filter(
          (a) => !remoteIds.has(a.id) && a.status !== "IN_PROGRESS"
        );
        return [...remoteAttempts.attempts, ...localExtras];
      })()
    : [...db.attempts];

  return sourceAttempts
    .sort(
      (a, b) =>
        new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    )
    .map((attempt) => {
      const pkg =
        packages.find((p) => p.id === attempt.packageId) ??
        SEED_PACKAGES.find((p) => p.id === attempt.packageId);
      return {
        id: attempt.id,
        packageId: attempt.packageId,
        packageTitle: pkg?.title ?? "Tryout CAT SKD 2026",
        mode: pkg?.mode ?? "MANDIRI",
        bundleId: pkg?.bundleId ?? null,
        partNumber: pkg?.partNumber ?? null,
        status: attempt.status,
        appliedTrack: attempt.appliedTrack,
        durationMinutes: attempt.durationMinutes,
        scoreTwk: attempt.scoreTwk,
        scoreTiu: attempt.scoreTiu,
        scoreTkp: attempt.scoreTkp,
        totalScore: attempt.totalScore,
        isPassedTwk: attempt.isPassedTwk,
        isPassedTiu: attempt.isPassedTiu,
        isPassedTkp: attempt.isPassedTkp,
        isPassedPg: attempt.isPassedPg,
        answeredCount: attempt.answeredCount,
        totalTimeSpentSec: attempt.totalTimeSpentSec,
        submittedAt: attempt.submittedAt,
        startedAt: attempt.startedAt,
      };
    });
}

export async function startExam(
  payload: StartExamRequest
): Promise<StartExamResponse> {
  let db = loadLocalDb();
  const pkg =
    SEED_PACKAGES.find((p) => p.id === payload.packageId) ?? SEED_PACKAGES[0]!;
  const reg =
    SEED_REGULATIONS.find((r) => r.track === db.user.selectedTrack) ??
    SEED_REGULATIONS[0]!;

  // Tandai sesi IN_PROGRESS yang sudah kedaluwarsa agar tidak terus menawarkan Lanjutkan Sesi
  const nowMs = Date.now();
  let expiredChanged = false;
  for (const item of db.attempts) {
    if (
      item.packageId === pkg.id &&
      item.status === "IN_PROGRESS" &&
      new Date(item.serverEndTime).getTime() <= nowMs
    ) {
      item.status = "EXPIRED";
      expiredChanged = true;
    }
  }
  if (expiredChanged) {
    saveLocalDb(db);
  }

  const remote = (await hasPersistentApi())
    ? await requestApiJson<StartExamResponse>("/api/exam/start", {
        method: "POST",
        body: JSON.stringify(payload),
      })
    : null;

  if (remote) {
    // Sinkronkan attempt dari backend persisten ke localStorage agar submit, histori,
    // halaman nilai, dan pembahasan selalu menemukan sesi tersebut.
    db = loadLocalDb();
    const remoteReg =
      SEED_REGULATIONS.find((r) => r.track === remote.appliedTrack) ?? reg;
    const remoteAttempt: ExamAttemptRecord = {
      id: remote.attemptId,
      userId: db.user.id,
      packageId: remote.packageId,
      regulationId: remoteReg.id,
      appliedTrack: remote.appliedTrack,
      status: remote.status,
      durationMinutes: remote.durationMinutes,
      startedAt: remote.startedAt,
      serverEndTime: remote.serverEndTime,
      submittedAt: null,
      scoreTwk: 0,
      scoreTiu: 0,
      scoreTkp: 0,
      totalScore: 0,
      isPassedTwk: false,
      isPassedTiu: false,
      isPassedTkp: false,
      isPassedPg: false,
      answeredCount: remote.savedAnswers.filter((a) => a.option !== null).length,
      totalTimeSpentSec: 0,
    };
    const idx = db.attempts.findIndex((a) => a.id === remote.attemptId);
    if (idx >= 0) {
      db.attempts[idx] = { ...db.attempts[idx]!, ...remoteAttempt };
    } else {
      db.attempts.unshift(remoteAttempt);
    }
    const existingDrafts = db.draftsByAttemptId[remote.attemptId] ?? {};
    for (const ans of remote.savedAnswers) {
      existingDrafts[ans.questionId] = ans;
    }
    db.draftsByAttemptId[remote.attemptId] = existingDrafts;
    saveLocalDb(db);
    return remote;
  }

  const orderedQuestions = resolveOrderedQuestions(pkg.id);

  // Resume active in-progress attempt on this package if still valid
  const existing = db.attempts.find(
    (a) =>
      a.packageId === pkg.id &&
      a.status === "IN_PROGRESS" &&
      new Date(a.serverEndTime).getTime() > Date.now()
  );

  if (existing) {
    const savedMap = db.draftsByAttemptId[existing.id] ?? {};
    return {
      attemptId: existing.id,
      packageId: pkg.id,
      packageTitle: pkg.title,
      mode: pkg.mode,
      status: existing.status,
      appliedTrack: existing.appliedTrack,
      durationMinutes: existing.durationMinutes,
      startedAt: existing.startedAt,
      serverEndTime: existing.serverEndTime,
      serverNow: new Date().toISOString(),
      resumed: true,
      regulation: {
        label: reg.label,
        pgTwk: reg.pgTwk,
        pgTiu: reg.pgTiu,
        pgTkp: reg.pgTkp,
        pgTotalMin: reg.pgTotalMin,
      },
      questions: sanitizeQuestions(orderedQuestions),
      savedAnswers: Object.values(savedMap),
    };
  }

  const localEnt = getLocalEntitlementFromDb(db);
  if (!isPackageUnlockedForUser(pkg, localEnt)) {
    if (payload.consumeQuota && localEnt.tryoutQuota > 0) {
      localEnt.tryoutQuota -= 1;
      localEnt.unlockedPackageIds.push(pkg.id);
      localEnt.updatedAt = new Date().toISOString();
      db.entitlement = localEnt;
      saveLocalDb(db);
    } else {
      throw new ApiClientError(
        403,
        "PAYMENT_REQUIRED",
        localEnt.tryoutQuota > 0
          ? `Paket "${pkg.title}" masih terkunci. Pakai 1 kuota Try Out (${localEnt.tryoutQuota} tersedia) atau upgrade All-Access.`
          : `Paket "${pkg.title}" masih terkunci. Beli Satuan 1 Paket, Bundling, atau Paket Lengkap All-Access untuk membukanya.`,
        {
          lockType: "TRYOUT_PACKAGE",
          packageId: pkg.id,
          packageCode: pkg.code,
          packageTitle: pkg.title,
          tryoutQuota: localEnt.tryoutQuota,
          canUseQuota: localEnt.tryoutQuota > 0,
        }
      );
    }
  }

  const now = new Date();
  const serverEndTime = new Date(
    now.getTime() + reg.durationMinutes * 60 * 1000
  ).toISOString();
  const attemptId = `attempt-${Date.now()}`;

  const attempt: ExamAttemptRecord = {
    id: attemptId,
    userId: db.user.id,
    packageId: pkg.id,
    regulationId: reg.id,
    appliedTrack: db.user.selectedTrack,
    status: "IN_PROGRESS",
    durationMinutes: reg.durationMinutes,
    startedAt: now.toISOString(),
    serverEndTime,
    submittedAt: null,
    scoreTwk: 0,
    scoreTiu: 0,
    scoreTkp: 0,
    totalScore: 0,
    isPassedTwk: false,
    isPassedTiu: false,
    isPassedTkp: false,
    isPassedPg: false,
    answeredCount: 0,
    totalTimeSpentSec: 0,
  };

  db.attempts.unshift(attempt);
  db.draftsByAttemptId[attemptId] = {};
  saveLocalDb(db);

  return {
    attemptId,
    packageId: pkg.id,
    packageTitle: pkg.title,
    mode: pkg.mode,
    status: attempt.status,
    appliedTrack: attempt.appliedTrack,
    durationMinutes: attempt.durationMinutes,
    startedAt: attempt.startedAt,
    serverEndTime: attempt.serverEndTime,
    serverNow: now.toISOString(),
    resumed: false,
    regulation: {
      label: reg.label,
      pgTwk: reg.pgTwk,
      pgTiu: reg.pgTiu,
      pgTkp: reg.pgTkp,
      pgTotalMin: reg.pgTotalMin,
    },
    questions: sanitizeQuestions(orderedQuestions),
    savedAnswers: [],
  };
}

export async function syncExamAnswer(
  payload: SyncAnswerRequest
): Promise<SyncAnswerResponse> {
  const db = loadLocalDb();
  const attemptDrafts = db.draftsByAttemptId[payload.attemptId] ?? {};
  const syncedAt = new Date().toISOString();
  attemptDrafts[payload.questionId] = {
    questionId: payload.questionId,
    questionNumber: payload.questionNumber ?? 1,
    option: payload.option,
    isDoubtful: payload.isDoubtful,
    timeSpentSec: payload.timeSpentSec,
    updatedAt: syncedAt,
  };
  db.draftsByAttemptId[payload.attemptId] = attemptDrafts;
  saveLocalDb(db);

  const remote = (await hasPersistentApi())
    ? await tryApiFetch<SyncAnswerResponse>("/api/exam/sync-answer", {
        method: "POST",
        body: JSON.stringify(payload),
      })
    : null;
  if (remote) return remote;

  const attempt = db.attempts.find((a) => a.id === payload.attemptId);
  const serverRemainingSec = attempt
    ? Math.max(
        0,
        Math.round(
          (new Date(attempt.serverEndTime).getTime() - Date.now()) / 1000
        )
      )
    : 0;

  return {
    attemptId: payload.attemptId,
    questionId: payload.questionId,
    syncedAt,
    serverRemainingSec,
    storageBackend: "memory",
  };
}

export async function submitExam(
  payload: SubmitExamRequest
): Promise<SubmitExamResponse> {
  const remote = (await hasPersistentApi())
    ? await tryApiFetch<SubmitExamResponse>("/api/exam/submit", {
        method: "POST",
        body: JSON.stringify(payload),
      })
    : null;

  const db = loadLocalDb();
  let attemptIdx = db.attempts.findIndex((a) => a.id === payload.attemptId);
  let existing = attemptIdx >= 0 ? db.attempts[attemptIdx] : undefined;

  // Fallback defensif bila attemptId berasal dari backend stateless atau sesi sebelumnya
  // sebelum tersinkron ke localStorage, selama konteks paket atau respons remote tersedia.
  if (!existing && (payload.packageId || remote)) {
    const resolvedPackageId = payload.packageId ?? DEFAULT_MANDIRI_PACKAGE_ID;
    const resolvedTrack =
      remote?.appliedTrack ?? payload.appliedTrack ?? db.user.selectedTrack;
    const reg =
      SEED_REGULATIONS.find((r) => r.track === resolvedTrack) ??
      SEED_REGULATIONS[0]!;
    const startedAt = payload.startedAt ?? new Date().toISOString();
    const durationMinutes = payload.durationMinutes ?? reg.durationMinutes;
    const serverEndTime =
      payload.serverEndTime ??
      new Date(
        new Date(startedAt).getTime() + durationMinutes * 60 * 1000
      ).toISOString();

    existing = {
      id: remote?.attemptId ?? payload.attemptId,
      userId: db.user.id,
      packageId: resolvedPackageId,
      regulationId: reg.id,
      appliedTrack: resolvedTrack,
      status: "IN_PROGRESS",
      durationMinutes,
      startedAt,
      serverEndTime,
      submittedAt: null,
      scoreTwk: 0,
      scoreTiu: 0,
      scoreTkp: 0,
      totalScore: 0,
      isPassedTwk: false,
      isPassedTiu: false,
      isPassedTkp: false,
      isPassedPg: false,
      answeredCount: 0,
      totalTimeSpentSec: 0,
    };
    db.attempts.unshift(existing);
    attemptIdx = 0;
  }

  if (existing) {
    const orderedQuestions = resolveOrderedQuestions(existing.packageId);
    const numByQId = new Map(
      orderedQuestions.map((item) => [item.question.id, item.questionNumber])
    );

    const draftMap = new Map<string, DraftAnswer>(
      Object.entries(db.draftsByAttemptId[existing.id] ?? {})
    );

    if (payload.fallbackAnswers) {
      const nowIso = new Date().toISOString();
      for (const item of payload.fallbackAnswers) {
        draftMap.set(item.questionId, {
          questionId: item.questionId,
          questionNumber: numByQId.get(item.questionId) ?? 1,
          option: item.option,
          isDoubtful: item.isDoubtful,
          timeSpentSec: item.timeSpentSec,
          updatedAt: nowIso,
        });
      }
    }

    const reg =
      SEED_REGULATIONS.find((r) => r.track === existing.appliedTrack) ??
      SEED_REGULATIONS[0]!;

    const graded = gradeExamAnswers(
      orderedQuestions,
      Array.from(draftMap.values())
    );
    const pg = evaluatePassingGrade(
      {
        scoreTwk: graded.scoreTwk,
        scoreTiu: graded.scoreTiu,
        scoreTkp: graded.scoreTkp,
        totalScore: graded.totalScore,
      },
      reg
    );

    const submittedAt = remote?.submittedAt ?? new Date().toISOString();
    const expired =
      Date.now() > new Date(existing.serverEndTime).getTime() + NETWORK_GRACE_MS;
    const status = remote?.status ?? (expired ? "EXPIRED" : "SUBMITTED");

    const updated: ExamAttemptRecord = {
      ...existing,
      id: remote?.attemptId ?? existing.id,
      status,
      submittedAt,
      scoreTwk: remote?.scoreTwk ?? graded.scoreTwk,
      scoreTiu: remote?.scoreTiu ?? graded.scoreTiu,
      scoreTkp: remote?.scoreTkp ?? graded.scoreTkp,
      totalScore: remote?.totalScore ?? graded.totalScore,
      isPassedTwk: remote?.passingGradeCheck.isPassedTwk ?? pg.isPassedTwk,
      isPassedTiu: remote?.passingGradeCheck.isPassedTiu ?? pg.isPassedTiu,
      isPassedTkp: remote?.passingGradeCheck.isPassedTkp ?? pg.isPassedTkp,
      isPassedPg: remote?.passingGradeCheck.isPassedPg ?? pg.isPassedPg,
      answeredCount: remote?.answeredCount ?? graded.answeredCount,
      totalTimeSpentSec: remote?.totalTimeSpentSec ?? graded.totalTimeSpentSec,
    };

    db.attempts[attemptIdx] = updated;
    db.answersByAttemptId[updated.id] = graded.gradedAnswers;
    saveLocalDb(db);

    if (remote) return remote;

    return {
      attemptId: updated.id,
      status: updated.status,
      submittedAt,
      appliedTrack: updated.appliedTrack,
      scoreTwk: updated.scoreTwk,
      scoreTiu: updated.scoreTiu,
      scoreTkp: updated.scoreTkp,
      totalScore: updated.totalScore,
      maxScores: { twk: 150, tiu: 175, tkp: 225, total: 550 },
      passingGradeCheck: {
        pgTwk: reg.pgTwk,
        pgTiu: reg.pgTiu,
        pgTkp: reg.pgTkp,
        pgTotalMin: reg.pgTotalMin,
        isPassedTwk: pg.isPassedTwk,
        isPassedTiu: pg.isPassedTiu,
        isPassedTkp: pg.isPassedTkp,
        isPassedTotal: pg.isPassedTotal,
        isPassedPg: pg.isPassedPg,
      },
      answeredCount: graded.answeredCount,
      totalQuestions: orderedQuestions.length,
      totalTimeSpentSec: graded.totalTimeSpentSec,
    };
  }

  if (remote) return remote;
  throw new Error("Sesi ujian tidak ditemukan.");
}

export async function fetchAnalytics(
  attemptId: string,
  filter: AnswerReviewFilter = "ALL"
): Promise<AnalyticsResponse> {
  const remote =
    attemptId !== DEMO_ANALYTICS_ATTEMPT_ID && (await hasPersistentApi())
      ? await tryApiFetch<AnalyticsResponse>(
          `/api/analytics/${encodeURIComponent(attemptId)}?filter=${filter}`
        )
      : null;
  if (remote) return remote;

  const db = loadLocalDb();
  let attempt =
    db.attempts.find((a) => a.id === attemptId && a.status !== "IN_PROGRESS") ??
    db.attempts.find((a) => a.status !== "IN_PROGRESS");

  if (!attempt) {
    const baseline = buildBaselineSeedAttempt(db.user);
    attempt = baseline.attempt;
    db.attempts.push(baseline.attempt);
    db.answersByAttemptId[baseline.attempt.id] = baseline.answers;
    saveLocalDb(db);
  }

  const orderedQuestions = resolveOrderedQuestions(attempt.packageId);
  const questionsById = new Map<string, QuestionRecord>(
    orderedQuestions.map((item) => [item.question.id, item.question])
  );
  const answers = db.answersByAttemptId[attempt.id] ?? [];
  const pkg =
    SEED_PACKAGES.find((p) => p.id === attempt.packageId) ?? SEED_PACKAGES[0]!;

  const formationsById = new Map(SEED_FORMATIONS.map((f) => [f.id, f]));
  const pinnedPairs = db.pinnedFormations
    .map((pin) => {
      const formation = formationsById.get(pin.formationId);
      return formation ? { pin, formation } : null;
    })
    .filter(
      (
        pair
      ): pair is { pin: PinnedFormationRecord; formation: FormationRecord } =>
        pair !== null
    );

  const payload = buildAnalyticsPayload({
    attempt,
    examPackage: pkg,
    answers,
    questionsById,
    pinnedFormations: pinnedPairs,
    rankingSnapshots: SEED_RANKING_SNAPSHOTS,
    filter,
  });

  const localEnt = getLocalEntitlementFromDb(db);
  if (!isPackageUnlockedForUser(pkg, localEnt)) {
    return {
      ...payload,
      answers: [],
      reviewLocked: true,
    };
  }

  return {
    ...payload,
    reviewLocked: false,
  };
}

export async function fetchFormations(
  params: FormationsQueryParams
): Promise<FormationsResponse> {
  const query = new URLSearchParams();
  if (params.edu) query.set("edu", params.edu);
  if (params.major) query.set("major", params.major);
  if (params.institution) query.set("institution", params.institution);
  if (params.institutionType) {
    query.set("institutionType", params.institutionType);
  }
  if (params.type) query.set("type", params.type);
  if (params.province) query.set("province", params.province);
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  const remote = await tryApiFetch<FormationsResponse>(
    `/api/formations${qs ? `?${qs}` : ""}`
  );
  if (remote) return remote;

  let items = SEED_FORMATIONS.filter((f) => {
    if (params.edu && f.educationLevel !== params.edu) return false;
    if (params.institutionType && f.institutionType !== params.institutionType) {
      return false;
    }
    if (params.type && f.needType !== params.type) return false;
    if (
      params.province &&
      !f.province.toLowerCase().includes(params.province.toLowerCase())
    ) {
      return false;
    }
    if (params.major) {
      const m = params.major.toLowerCase();
      if (!f.majors.some((item) => item.toLowerCase().includes(m))) {
        return false;
      }
    }
    if (params.institution) {
      const q = params.institution.toLowerCase();
      const hay =
        `${f.institutionName} ${f.positionName} ${f.workUnit} ${f.placementLocation} ${f.majors.join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  items = [...items].sort((a, b) => {
    if (params.sortBy === "quota_desc") return b.quota - a.quota;
    if (params.sortBy === "salary_desc") return b.salaryMax - a.salaryMax;
    if (params.sortBy === "tightening_desc") {
      return b.tighteningRatio - a.tighteningRatio;
    }
    return a.tighteningRatio - b.tighteningRatio;
  });

  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  return {
    items: items.slice((page - 1) * limit, page * limit),
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
    },
  };
}

export async function fetchPinnedFormations(): Promise<PinFormationResponse> {
  if (await hasPersistentApi()) {
    const remote = await tryApiFetch<PinFormationResponse>("/api/formations/pin");
    if (remote?.pinned) {
      const db = loadLocalDb();
      db.pinnedFormations = remote.pinned.map((p) => ({
        id: `pin-${p.formation.id}`,
        userId: db.user.id,
        formationId: p.formation.id,
        isPrimary: p.isPrimary,
        slotOrder: p.slotOrder,
        createdAt: new Date().toISOString(),
      }));
      saveLocalDb(db);
      return remote;
    }
  }

  const db = loadLocalDb();
  const byId = new Map(SEED_FORMATIONS.map((f) => [f.id, f]));
  const pinned = db.pinnedFormations
    .slice()
    .sort((a, b) => a.slotOrder - b.slotOrder)
    .map((p) => {
      const formation = byId.get(p.formationId);
      return formation
        ? { slotOrder: p.slotOrder, isPrimary: p.isPrimary, formation }
        : null;
    })
    .filter((x): x is PinFormationResponse["pinned"][number] => x !== null);
  return { pinned };
}

export async function pinFormation(
  payload: PinFormationRequest
): Promise<PinFormationResponse> {
  const remote = (await hasPersistentApi())
    ? await tryApiFetch<PinFormationResponse>("/api/formations/pin", {
        method: "POST",
        body: JSON.stringify(payload),
      })
    : null;

  const db = loadLocalDb();
  const isPrimary = payload.isPrimary ?? false;

  // Remove any previous pin for the same formation
  db.pinnedFormations = db.pinnedFormations.filter(
    (p) => p.formationId !== payload.formationId
  );

  if (isPrimary) {
    // Demote old primary to competitor (keep max 2 competitors)
    db.pinnedFormations = db.pinnedFormations.map((p) => ({
      ...p,
      isPrimary: false,
    }));
    while (db.pinnedFormations.length >= 3) {
      db.pinnedFormations.pop();
    }
    db.pinnedFormations.unshift({
      id: `pin-${Date.now()}`,
      userId: db.user.id,
      formationId: payload.formationId,
      isPrimary: true,
      slotOrder: 1,
      createdAt: new Date().toISOString(),
    });
  } else {
    const competitors = db.pinnedFormations.filter((p) => !p.isPrimary);
    if (competitors.length >= 2) {
      const oldestCompetitorId = competitors[competitors.length - 1]?.id;
      db.pinnedFormations = db.pinnedFormations.filter(
        (p) => p.id !== oldestCompetitorId
      );
    }
    db.pinnedFormations.push({
      id: `pin-${Date.now()}`,
      userId: db.user.id,
      formationId: payload.formationId,
      isPrimary: false,
      slotOrder: 2,
      createdAt: new Date().toISOString(),
    });
  }

  db.pinnedFormations = db.pinnedFormations.slice(0, 3).map((p, index) => ({
    ...p,
    isPrimary: index === 0 ? p.isPrimary : false,
    slotOrder: (index + 1) as 1 | 2 | 3,
  }));

  saveLocalDb(db);

  if (remote) return remote;
  return fetchPinnedFormations();
}

export async function unpinFormation(
  formationId: string
): Promise<PinFormationResponse> {
  const remote = (await hasPersistentApi())
    ? await tryApiFetch<PinFormationResponse>(
        `/api/formations/pin?formationId=${encodeURIComponent(formationId)}`,
        { method: "DELETE" }
      )
    : null;

  const db = loadLocalDb();
  db.pinnedFormations = db.pinnedFormations
    .filter((p) => p.formationId !== formationId)
    .map((p, index) => ({
      ...p,
      slotOrder: (index + 1) as 1 | 2 | 3,
    }));
  saveLocalDb(db);

  if (remote) return remote;
  return fetchPinnedFormations();
}

export async function fetchLearningAnalytics(
  filter: LearningAnalyticsFilter = "ALL"
): Promise<LearningAnalyticsOverview> {
  const packagesInScope =
    filter === "ALL"
      ? SEED_PACKAGES
      : SEED_PACKAGES.filter((p) => p.bundleId === filter);
  const packageIdSet = new Set(packagesInScope.map((p) => p.id));
  const packageMap = new Map(SEED_PACKAGES.map((p) => [p.id, p]));
  const questionById = new Map(ALL_SEED_QUESTIONS.map((q) => [q.id, q]));

  // Sinkronkan riwayat attempt dari server saat API persisten aktif agar data
  // dashboard/analisa lintas perangkat selalu akurat untuk akun yang login.
  if (await hasPersistentApi()) {
    const remoteAttempts = await tryApiFetch<{ attempts: ExamAttemptRecord[] }>(
      "/api/packages?resource=attempts"
    );
    if (remoteAttempts?.attempts) {
      const dbSync = loadLocalDb();
      const byId = new Map(dbSync.attempts.map((a) => [a.id, a]));
      for (const ra of remoteAttempts.attempts) {
        byId.set(ra.id, ra);
      }
      dbSync.attempts = Array.from(byId.values());
      const missingSubmitted = remoteAttempts.attempts
        .filter(
          (a) =>
            a.status !== "IN_PROGRESS" &&
            !dbSync.answersByAttemptId[a.id]?.length
        )
        .slice(0, 6);
      if (missingSubmitted.length > 0) {
        const fetchedDetails = await Promise.all(
          missingSubmitted.map((a) =>
            tryApiFetch<AnalyticsResponse>(
              `/api/analytics/${encodeURIComponent(a.id)}?filter=ALL`
            )
          )
        );
        fetchedDetails.forEach((detail, idx) => {
          const targetAttempt = missingSubmitted[idx]!;
          if (detail?.answers?.length) {
            dbSync.answersByAttemptId[targetAttempt.id] = detail.answers.map(
              (item) => ({
                questionId: item.questionId,
                questionNumber: item.questionNumber,
                selectedOption: item.selectedOption,
                isDoubtful: item.isDoubtful,
                timeSpentSec: item.timeSpentSec,
                awardedScore: item.awardedScore,
                isCorrect:
                  item.category === "TKP" ? null : item.awardedScore === 5,
              })
            );
          }
        });
      }
      saveLocalDb(dbSync);
    }
  }

  const db = loadLocalDb();
  const reg =
    SEED_REGULATIONS.find((r) => r.track === db.user.selectedTrack) ??
    SEED_REGULATIONS[0]!;

  const submittedInScope = db.attempts
    .filter(
      (a) =>
        a.status !== "IN_PROGRESS" &&
        (filter === "ALL" || packageIdSet.has(a.packageId))
    )
    .sort(
      (a, b) =>
        new Date(a.submittedAt ?? a.startedAt).getTime() -
        new Date(b.submittedAt ?? b.startedAt).getTime()
    );

  const completedPackageIds = new Set(submittedInScope.map((a) => a.packageId));
  const completedSessionsCount = submittedInScope.length;
  const latestAttempt = submittedInScope[submittedInScope.length - 1] ?? null;

  const highestScore =
    completedSessionsCount > 0
      ? Math.max(...submittedInScope.map((a) => a.totalScore))
      : 0;
  const averageScore =
    completedSessionsCount > 0
      ? Math.round(
          submittedInScope.reduce((acc, a) => acc + a.totalScore, 0) /
            completedSessionsCount
        )
      : 0;

  let trendDeltaPercent: number | null = null;
  if (completedSessionsCount >= 2) {
    const prev = submittedInScope[completedSessionsCount - 2]!;
    const curr = submittedInScope[completedSessionsCount - 1]!;
    if (prev.totalScore > 0) {
      trendDeltaPercent = Number(
        (((curr.totalScore - prev.totalScore) / prev.totalScore) * 100).toFixed(
          2
        )
      );
    }
  }

  let totalQuestionsInSessions = 0;
  let answeredQuestionsCount = 0;
  let unansweredQuestionsCount = 0;
  let correctQuestionsCount = 0;
  let wrongQuestionsCount = 0;
  let totalStudyTimeSec = 0;

  const subtestAcc: Record<
    TestCategory,
    { correct: number; total: number; scoreSum: number; sessions: number }
  > = {
    TWK: { correct: 0, total: 0, scoreSum: 0, sessions: completedSessionsCount },
    TIU: { correct: 0, total: 0, scoreSum: 0, sessions: completedSessionsCount },
    TKP: { correct: 0, total: 0, scoreSum: 0, sessions: completedSessionsCount },
  };

  const sessionAccuracyByAttemptId = new Map<string, number>();

  for (const attempt of submittedInScope) {
    totalStudyTimeSec += attempt.totalTimeSpentSec;
    subtestAcc.TWK.scoreSum += attempt.scoreTwk;
    subtestAcc.TIU.scoreSum += attempt.scoreTiu;
    subtestAcc.TKP.scoreSum += attempt.scoreTkp;

    const answers = db.answersByAttemptId[attempt.id] ?? [];
    const sessionTotal = answers.length > 0 ? answers.length : 110;
    totalQuestionsInSessions += sessionTotal;

    let sessionOptimal = 0;
    for (const ans of answers) {
      const q = questionById.get(ans.questionId);
      const cat: TestCategory = q?.category ?? "TWK";
      subtestAcc[cat].total += 1;

      if (ans.selectedOption === null) {
        unansweredQuestionsCount += 1;
        continue;
      }

      answeredQuestionsCount += 1;
      const isOptimal =
        cat === "TKP" ? ans.awardedScore === 5 : Boolean(ans.isCorrect);
      if (isOptimal) {
        correctQuestionsCount += 1;
        subtestAcc[cat].correct += 1;
        sessionOptimal += 1;
      } else {
        wrongQuestionsCount += 1;
      }
    }

    sessionAccuracyByAttemptId.set(
      attempt.id,
      sessionTotal > 0
        ? Number(((sessionOptimal / sessionTotal) * 100).toFixed(1))
        : 0
    );
  }

  const overallAccuracyPercent =
    totalQuestionsInSessions > 0
      ? Number(
          ((correctQuestionsCount / totalQuestionsInSessions) * 100).toFixed(2)
        )
      : 0;

  const subtestMeta: Record<
    TestCategory,
    { name: string; maxSubtestScore: number; passingGrade: number | null }
  > = {
    TWK: {
      name: "Tes Wawasan Kebangsaan",
      maxSubtestScore: 150,
      passingGrade: reg.pgTwk,
    },
    TIU: {
      name: "Tes Intelegensi Umum",
      maxSubtestScore: 175,
      passingGrade: reg.pgTiu,
    },
    TKP: {
      name: "Tes Karakteristik Pribadi",
      maxSubtestScore: 225,
      passingGrade: reg.pgTkp,
    },
  };

  const subtests: SubtestPerformanceSummary[] = (
    ["TKP", "TIU", "TWK"] as TestCategory[]
  )
    .map((cat) => {
      const acc = subtestAcc[cat];
      const meta = subtestMeta[cat];
      const accuracyPercent =
        acc.total > 0 ? Number(((acc.correct / acc.total) * 100).toFixed(1)) : 0;
      const averageSubtestScore =
        acc.sessions > 0
          ? Number((acc.scoreSum / acc.sessions).toFixed(1))
          : 0;
      return {
        category: cat,
        name: meta.name,
        accuracyPercent,
        inaccuracyPercent:
          acc.total > 0 ? Number((100 - accuracyPercent).toFixed(1)) : 0,
        correctCount: acc.correct,
        totalQuestions: acc.total,
        averageScore: averageSubtestScore,
        maxSubtestScore: meta.maxSubtestScore,
        passingGrade: meta.passingGrade,
        sessionCount: acc.sessions,
      };
    })
    .sort((a, b) => b.accuracyPercent - a.accuracyPercent);

  const strongestSubtest =
    completedSessionsCount > 0 ? (subtests[0] ?? null) : null;
  const weakestSubtest =
    completedSessionsCount > 0 ? (subtests[subtests.length - 1] ?? null) : null;

  const trendPoints = submittedInScope.map((a) => {
    const pkg = packageMap.get(a.packageId);
    const dt = new Date(a.submittedAt ?? a.startedAt);
    const dateLabel = dt.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
    });
    const timeLabel = dt.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return {
      attemptId: a.id,
      dateLabel: `${dateLabel} ${timeLabel}`,
      shortTitle: pkg?.partNumber
        ? `Part ${pkg.partNumber}`
        : (pkg?.code ?? "Tryout"),
      totalScore: a.totalScore,
      isHighest: a.totalScore === highestScore && highestScore > 0,
    };
  });

  const recentSessions = [...submittedInScope].reverse().map((a) => {
    const pkg = packageMap.get(a.packageId);
    return {
      attemptId: a.id,
      packageId: a.packageId,
      packageTitle: pkg?.title ?? "Tryout CAT SKD 2026",
      submittedAt: a.submittedAt ?? a.startedAt,
      totalQuestions: pkg?.totalQuestions ?? 110,
      totalScore: a.totalScore,
      accuracyPercent: sessionAccuracyByAttemptId.get(a.id) ?? 0,
      timeSpentMinutes: Math.max(1, Math.round(a.totalTimeSpentSec / 60)),
      isPassedPg: a.isPassedPg,
    };
  });

  return {
    filter,
    totalPackagesInScope: packagesInScope.length,
    completedPackagesCount: completedPackageIds.size,
    completedSessionsCount,
    lastWorkedAt: latestAttempt?.submittedAt ?? latestAttempt?.startedAt ?? null,
    highestScore,
    averageScore,
    trendDeltaPercent,
    overallAccuracyPercent,
    totalQuestionsInSessions,
    answeredQuestionsCount,
    unansweredQuestionsCount,
    correctQuestionsCount,
    wrongQuestionsCount,
    totalStudyTimeSec,
    strongestSubtest,
    weakestSubtest,
    subtests: completedSessionsCount > 0 ? subtests : [],
    trendPoints,
    recentSessions,
  };
}

export function getTryoutModeLabel(mode: TryoutMode): string {
  return mode === "AKBAR" ? "Tryout Akbar Nasional" : "Tryout Mandiri";
}

export function getBundleSeriesLabel(bundleId?: BundleSeriesId | null): string {
  const found = SEED_TRYOUT_BUNDLES.find((b) => b.id === bundleId);
  return found?.shortTitle ?? "Tryout SKD 2026";
}

export async function fetchEntitlements(): Promise<EntitlementsResponse> {
  if (await hasPersistentApi()) {
    const remote = await tryApiFetch<EntitlementsResponse>("/api/entitlements");
    if (remote?.entitlement) {
      const db = loadLocalDb();
      db.entitlement = remote.entitlement;
      db.transactions = remote.transactions;
      saveLocalDb(db);
      return remote;
    }
  }
  const db = loadLocalDb();
  const entitlement = getLocalEntitlementFromDb(db);
  saveLocalDb(db);
  return {
    entitlement,
    catalog: [...BILLING_CATALOG],
    transactions: (db.transactions ?? []).slice(),
  };
}

export async function unlockTryoutPackage(
  payload: UnlockPackageRequest
): Promise<UnlockPackageResponse> {
  if (await hasPersistentApi()) {
    const remote = await requestApiJson<UnlockPackageResponse>(
      "/api/unlock-package",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
    if (remote) {
      const db = loadLocalDb();
      db.entitlement = remote.entitlement;
      saveLocalDb(db);
      return remote;
    }
  }

  const db = loadLocalDb();
  const pkg = SEED_PACKAGES.find((p) => p.id === payload.packageId);
  if (!pkg) {
    throw new ApiClientError(404, "NOT_FOUND", "Paket tryout tidak ditemukan.");
  }
  const ent = getLocalEntitlementFromDb(db);
  if (isPackageUnlockedForUser(pkg, ent)) {
    return {
      unlocked: true,
      consumedQuota: false,
      packageId: pkg.id,
      entitlement: ent,
    };
  }
  if (ent.tryoutQuota <= 0) {
    throw new ApiClientError(
      403,
      "PAYMENT_REQUIRED",
      "Kuota paket Try Out Anda habis. Beli Paket Satuan, Bundling, atau All-Access.",
      {
        lockType: "TRYOUT_PACKAGE",
        packageId: pkg.id,
        tryoutQuota: 0,
        canUseQuota: false,
      }
    );
  }
  ent.tryoutQuota -= 1;
  ent.unlockedPackageIds.push(pkg.id);
  ent.updatedAt = new Date().toISOString();
  db.entitlement = ent;
  saveLocalDb(db);
  return {
    unlocked: true,
    consumedQuota: true,
    packageId: pkg.id,
    entitlement: { ...ent, unlockedPackageIds: ent.unlockedPackageIds.slice() },
  };
}

export async function createTransaction(
  payload: CreateTransactionRequest
): Promise<CreateTransactionResponse> {
  if (await hasPersistentApi()) {
    const remote = await requestApiJson<CreateTransactionResponse>(
      "/api/create-transaction",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
    if (remote) {
      return remote;
    }
  }

  const spec = BILLING_BY_CODE.get(payload.packageCode);
  if (!spec) {
    throw new ApiClientError(404, "NOT_FOUND", "Paket pembayaran tidak ditemukan.");
  }
  const orderId = `CPNS-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  const qrisPayload = buildQrisPayloadString({ orderId, amount: spec.amount });
  const QRCodeMod = await import("qrcode");
  const qrCodeDataUrl = await QRCodeMod.default.toDataURL(qrisPayload, {
    width: 280,
    margin: 2,
  });

  const runtimeEnv = getClientRuntimeEnv();
  const allowSimulation =
    runtimeEnv.VITE_ALLOW_PAYMENT_SIMULATION === "true" || !runtimeEnv.PROD;

  const db = loadLocalDb();
  const tx: TransactionRecord = {
    id: `tx-${Date.now()}`,
    orderId,
    userId: db.user.id,
    packageCode: spec.code,
    quotaGranted: spec.quotaGranted,
    drillingQuotaGranted: spec.drillingQuotaGranted,
    grantUnlimitedDrilling: spec.grantUnlimitedDrilling,
    grantAllAccess: spec.grantAllAccess,
    amount: spec.amount,
    status: "pending",
    paymentMethod: payload.paymentMethod ?? "qris_static_sim",
    paymentPayload: {
      packageName: spec.name,
      shortLabel: spec.shortLabel,
      targetPackageId: payload.targetPackageId ?? null,
      merchantNmid: GOPAY_MERCHANT_QRIS_META.nmid,
      qrisPayload,
    },
    paidAt: null,
    createdAt: new Date().toISOString(),
  };
  db.transactions = [tx, ...(db.transactions ?? [])];
  saveLocalDb(db);

  return {
    transaction: tx,
    qrisPayload,
    staticQrisPayload: GOPAY_MERCHANT_STATIC_QRIS,
    merchantName: GOPAY_MERCHANT_QRIS_META.merchantName,
    merchantNmid: GOPAY_MERCHANT_QRIS_META.nmid,
    qrCodeDataUrl,
    ...(allowSimulation ? { confirmSignature: `local-sim-${orderId}` } : {}),
    simulatedGateway: allowSimulation,
    message: `Invoice QRIS GoPay Merchant ${orderId} siap dibayar (${spec.priceDisplay}).`,
  };
}

export async function confirmPaymentWebhook(
  payload: PaymentWebhookRequest
): Promise<PaymentWebhookResponse> {
  if (await hasPersistentApi()) {
    const remote = await requestApiJson<PaymentWebhookResponse>(
      "/api/payment-webhook",
      {
        method: "POST",
        headers: payload.signature
          ? { "x-signature": payload.signature }
          : undefined,
        body: JSON.stringify(payload),
      }
    );
    if (remote) {
      const db = loadLocalDb();
      db.entitlement = remote.entitlement;
      db.transactions = [
        remote.transaction,
        ...(db.transactions ?? []).filter(
          (t) => t.orderId !== remote.transaction.orderId
        ),
      ];
      saveLocalDb(db);
      return remote;
    }
  }

  const db = loadLocalDb();
  const list = db.transactions ?? [];
  const idx = list.findIndex((t) => t.orderId === payload.orderId);
  if (idx < 0) {
    throw new ApiClientError(404, "NOT_FOUND", "Transaksi tidak ditemukan.");
  }
  const tx = list[idx]!;
  const ent = getLocalEntitlementFromDb(db);

  if (payload.status === "paid" && tx.status === "pending") {
    tx.status = "paid";
    tx.paidAt = new Date().toISOString();
    ent.hasAllAccess = ent.hasAllAccess || tx.grantAllAccess;
    ent.tryoutQuota += tx.quotaGranted;
    ent.drillingQuota += tx.drillingQuotaGranted;
    ent.hasUnlimitedDrilling =
      ent.hasUnlimitedDrilling || tx.grantUnlimitedDrilling || tx.grantAllAccess;
    ent.updatedAt = new Date().toISOString();
    list[idx] = tx;
    db.transactions = list;
    db.entitlement = ent;
    saveLocalDb(db);
    return { transaction: tx, entitlement: ent, newlyPaid: true };
  }

  if (tx.status === "pending" && payload.status !== "paid") {
    tx.status = payload.status;
    list[idx] = tx;
    db.transactions = list;
    saveLocalDb(db);
  }
  return { transaction: tx, entitlement: ent, newlyPaid: false };
}

export async function consumeLocalDrillingEntitlementIfNeeded(
  preview = false
): Promise<{ isPreview: boolean }> {
  const db = loadLocalDb();
  const ent = getLocalEntitlementFromDb(db);
  if (ent.hasAllAccess || ent.hasUnlimitedDrilling) {
    return { isPreview: false };
  }
  if (preview) {
    return { isPreview: true };
  }
  if (ent.drillingQuota > 0) {
    ent.drillingQuota -= 1;
    ent.updatedAt = new Date().toISOString();
    db.entitlement = ent;
    saveLocalDb(db);
    return { isPreview: false };
  }
  throw new ApiClientError(
    403,
    "PAYMENT_REQUIRED",
    "Kuota drilling soal Anda habis (0 tersisa). Gunakan Mode Preview Gratis 5 soal atau upgrade paket.",
    {
      lockType: "DRILLING",
      previewAvailable: true,
      drillingQuota: 0,
    }
  );
}

export {
  BILLING_BY_CODE,
  BILLING_CATALOG,
  DEFAULT_AKBAR_PACKAGE_ID,
  DEFAULT_MANDIRI_PACKAGE_ID,
  GOPAY_MERCHANT_QRIS_META,
  GOPAY_MERCHANT_STATIC_QRIS,
  SEED_TRYOUT_BUNDLES,
};
export type { TryoutBundleSeries };
