import {
  buildDrillingSeenStats,
  cryptoRandomFloat,
  cryptoShuffle,
  selectDrillingQuestionsStratified,
  type DrillingSeenStats,
} from "@api/_lib/drilling-selector";
import {
  buildAnswerReviewAndTopics,
  gradeExamAnswers,
  IDEAL_SEC_PER_QUESTION,
} from "@api/_lib/scoring";
import {
  consumeLocalDrillingEntitlementIfNeeded,
  hasPersistentApi,
  requestApiJson,
  tryApiFetch,
} from "@/app/lib/api-client";
import { getScopedStorageKey } from "@/app/lib/auth-scope";
import { sanitizeQuestions } from "@/app/lib/exam-helpers";
import {
  ALL_DRILLING_QUESTIONS,
  SEED_REGULATIONS,
  SEED_TOPICS,
} from "@/data/seed-data";
import type {
  ActiveDrillingSession,
  DrillingCategoryMeta,
  DrillingCurriculumMetaResponse,
  DrillingHistoryItem,
  DrillingResult,
} from "@/types/drilling";

const DRILLING_QUESTION_BANK: QuestionRecord[] = ALL_DRILLING_QUESTIONS;

let remoteDrillingMetaCache: DrillingCurriculumMetaResponse | null = null;
const remoteDrillingResultCache = new Map<string, DrillingResult>();

export function resetDrillingClientCacheForTests(): void {
  remoteDrillingMetaCache = null;
  remoteDrillingResultCache.clear();
}
import type {
  AnswerReviewItem,
  SanitizedQuestion,
  TopicBreakdownItem,
} from "@/types/api";
import type {
  DraftAnswer,
  GradedAnswerRecord,
  LearningTopicRecord,
  OptionKey,
  QuestionRecord,
  TestCategory,
} from "@/types/domain";

const DRILLING_STORAGE_KEY = "sahabat_cpns_drilling_v1";

export const DRILLING_DURATIONS = [10, 20, 30, 40] as const;
export type DrillingDurationMinutes = (typeof DRILLING_DURATIONS)[number];

export const DRILLING_QUESTION_PRESETS = [5, 10, 20, 30] as const;
export const DRILLING_PER_QUESTION_SECS = [40, 50, 60] as const;

export type DrillingTimingMode = "TOTAL" | "PER_QUESTION";
export type DrillingSessionStatus = "IN_PROGRESS" | "SUBMITTED" | "ABANDONED";

export type {
  ActiveDrillingSession,
  DrillingCategoryMeta,
  DrillingHistoryItem,
  DrillingResult,
};

export interface DrillingCategoryAllocation {
  category: TestCategory;
  count: number;
  percent: number;
  availableCount: number;
}

export interface DrillingConfig {
  selectedTopicSlugs: string[];
  questionCount: number;
  timingMode: DrillingTimingMode;
  durationMinutes: DrillingDurationMinutes;
  perQuestionSeconds: number;
  shuffle: boolean;
}

interface StoredDrillingSession {
  sessionId: string;
  title: string;
  categories: TestCategory[];
  selectedTopicSlugs: string[];
  timingMode: DrillingTimingMode;
  durationMinutes: number;
  perQuestionSeconds: number;
  status: DrillingSessionStatus;
  startedAt: string;
  serverEndTime: string;
  submittedAt: string | null;
  currentIndex: number;
  questionRefs: Array<{ questionNumber: number; questionId: string }>;
  drafts: Record<string, DraftAnswer>;
  gradedSummary?: {
    answeredCount: number;
    obtainedScore: number;
    maxScore: number;
    accuracyPercent: number;
    maxPointCount: number;
    totalTimeSpentSec: number;
    avgSecPerQuestion: number;
    gradedAnswers: GradedAnswerRecord[];
  };
}

interface StoredDrillingDb {
  sessions: StoredDrillingSession[];
}

const CATEGORY_META_STATIC: Record<
  TestCategory,
  { title: string; subtitle: string; scoringRule: string }
> = {
  TWK: {
    title: "Tes Wawasan Kebangsaan",
    subtitle: "Nasionalisme, Integritas, Bela Negara, Empat Pilar & EYD V",
    scoringRule: "Benar +5 · Salah/Kosong 0",
  },
  TIU: {
    title: "Tes Intelegensi Umum",
    subtitle: "Verbal Analitis/Induktif/Silogisme, Numerik & Figural 2026",
    scoringRule: "Benar +5 · Salah/Kosong 0",
  },
  TKP: {
    title: "Tes Karakteristik Pribadi",
    subtitle: "Pelayanan Publik, Jejaring, Sosbud, Adaptasi TIK, Profesionalisme & Anti Radikalisme",
    scoringRule: "Bobot Berjenjang 1–5 · Kosong 0",
  },
};

function loadDrillingDb(): StoredDrillingDb {
  try {
    const raw = window.localStorage.getItem(
      getScopedStorageKey(DRILLING_STORAGE_KEY)
    );
    if (!raw) return { sessions: [] };
    const parsed = JSON.parse(raw) as Partial<StoredDrillingDb>;
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch {
    return { sessions: [] };
  }
}

function saveDrillingDb(db: StoredDrillingDb) {
  try {
    window.localStorage.setItem(
      getScopedStorageKey(DRILLING_STORAGE_KEY),
      JSON.stringify(db)
    );
  } catch {
    // Abaikan error kuota penyimpanan
  }
}

/** Ringkasan bank soal & submateri resmi SKD 2026 per kategori. */
export function getDrillingCurriculumMeta(): DrillingCategoryMeta[] {
  if (remoteDrillingMetaCache?.categories?.length) {
    return remoteDrillingMetaCache.categories;
  }
  const umumReg = SEED_REGULATIONS.find((r) => r.track === "UMUM");
  const categories: TestCategory[] = ["TWK", "TIU", "TKP"];
  return categories.map((cat) => {
    const topics = SEED_TOPICS.filter((t) => t.category === cat).sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    const questionCount = DRILLING_QUESTION_BANK.filter(
      (q) => q.category === cat
    ).length;
    const passingGradeMin =
      cat === "TWK"
        ? (umumReg?.pgTwk ?? 65)
        : cat === "TIU"
          ? (umumReg?.pgTiu ?? 80)
          : (umumReg?.pgTkp ?? 166);

    return {
      category: cat,
      ...CATEGORY_META_STATIC[cat],
      passingGradeMin,
      questionCount,
      topics,
    };
  });
}

/** Menghitung jumlah soal tersedia untuk sekumpulan sub-topik yang dicentang. */
export function getAvailableQuestionCount(selectedTopicSlugs: string[]): number {
  if (selectedTopicSlugs.length === 0) return 0;
  if (remoteDrillingMetaCache?.topicCounts) {
    return selectedTopicSlugs.reduce(
      (sum, slug) => sum + (remoteDrillingMetaCache?.topicCounts[slug] ?? 0),
      0
    );
  }
  const slugSet = new Set(selectedTopicSlugs);
  return DRILLING_QUESTION_BANK.filter((q) => slugSet.has(q.topicSlug)).length;
}

/** Mengembalikan peta jumlah soal Drilling per `topicSlug`. */
export function getTopicQuestionCountMap(): Record<string, number> {
  if (remoteDrillingMetaCache?.topicCounts) {
    return remoteDrillingMetaCache.topicCounts;
  }
  const counts: Record<string, number> = {};
  for (const q of DRILLING_QUESTION_BANK) {
    counts[q.topicSlug] = (counts[q.topicSlug] ?? 0) + 1;
  }
  return counts;
}

/**
 * Mengestimasi pembagian jumlah soal per kategori (TWK/TIU/TKP) berdasarkan
 * proporsi bank soal pada submateri yang dipilih pengguna.
 */
export function estimateCategoryDistribution(
  selectedTopicSlugs: string[],
  requestedCount: number
): DrillingCategoryAllocation[] {
  if (selectedTopicSlugs.length === 0 || requestedCount <= 0) return [];
  const slugSet = new Set(selectedTopicSlugs);
  const matching = DRILLING_QUESTION_BANK.filter((q) =>
    slugSet.has(q.topicSlug)
  );
  const totalAvailable = matching.length;
  if (totalAvailable === 0) return [];

  const effectiveTotal = Math.min(requestedCount, totalAvailable);
  const categories: TestCategory[] = ["TWK", "TIU", "TKP"];
  const activeBuckets = categories
    .map((cat) => ({
      category: cat,
      availableCount: matching.filter((q) => q.category === cat).length,
    }))
    .filter((b) => b.availableCount > 0);

  if (activeBuckets.length === 0) return [];

  // Alokasi terbesar-sisa (Hamilton) agar tepat berjumlah effectiveTotal
  const rawAlloc = activeBuckets.map((b) => {
    const exact = (b.availableCount / totalAvailable) * effectiveTotal;
    const floor = Math.min(b.availableCount, Math.floor(exact));
    return {
      ...b,
      count: floor,
      remainder: exact - floor,
    };
  });

  let assigned = rawAlloc.reduce((sum, item) => sum + item.count, 0);
  const byRemainder = rawAlloc
    .slice()
    .sort((a, b) => b.remainder - a.remainder);

  let guard = 0;
  while (assigned < effectiveTotal && guard < 100) {
    guard++;
    for (const bucket of byRemainder) {
      if (assigned >= effectiveTotal) break;
      const target = rawAlloc.find((r) => r.category === bucket.category)!;
      if (target.count < target.availableCount) {
        target.count += 1;
        assigned += 1;
      }
    }
  }

  return rawAlloc.map((b) => ({
    category: b.category,
    count: b.count,
    percent: Math.round((b.count / effectiveTotal) * 100),
    availableCount: b.availableCount,
  }));
}

function buildDrillingTitle(
  categories: TestCategory[],
  selectedTopicSlugs: string[],
  questionCount: number
): string {
  const catText = categories.join(" · ");
  const totalTopics = SEED_TOPICS.length;
  if (selectedTopicSlugs.length >= totalTopics) {
    return `Drilling Campuran SKD (${questionCount} Soal)`;
  }
  if (categories.length === 1) {
    return `Drilling Fokus ${categories[0]} (${questionCount} Soal)`;
  }
  return `Drilling ${catText} (${questionCount} Soal)`;
}

/** Membagi kuota jumlah soal secara merata/terstratifikasi antar sub-topik dalam kategori. */
function allocateQuestionsAcrossTopics(
  bucketQuestions: QuestionRecord[],
  targetCount: number,
  shuffle: boolean,
  seenStats?: DrillingSeenStats
): QuestionRecord[] {
  if (targetCount <= 0 || bucketQuestions.length === 0) return [];
  const bySlug = new Map<string, QuestionRecord[]>();
  for (const q of bucketQuestions) {
    const list = bySlug.get(q.topicSlug);
    if (list) list.push(q);
    else bySlug.set(q.topicSlug, [q]);
  }
  const poolsByTopicId = Array.from(bySlug.entries()).map(([topicId, pool]) => ({
    topicId,
    pool,
  }));
  return selectDrillingQuestionsStratified(
    poolsByTopicId,
    targetCount,
    shuffle,
    seenStats
  );
}

/** Memulai sesi drilling baru dan menyimpannya ke riwayat lokal. */
export function startDrillingSession(
  config: DrillingConfig
): ActiveDrillingSession {
  const slugSet = new Set(config.selectedTopicSlugs);
  const matching = DRILLING_QUESTION_BANK.filter((q) =>
    slugSet.has(q.topicSlug)
  );
  if (matching.length === 0) {
    throw new Error("Pilih minimal satu kategori atau submateri terlebih dahulu.");
  }

  const db = loadDrillingDb();
  const seenStats = config.shuffle
    ? buildDrillingSeenStats(
        db.sessions.slice(0, 30).map((s) => ({
          id: s.sessionId,
          questionRefs: s.questionRefs,
          createdAt: s.startedAt,
        }))
      )
    : undefined;

  const allocation = estimateCategoryDistribution(
    config.selectedTopicSlugs,
    config.questionCount
  );

  const selectedPool: QuestionRecord[] = [];
  for (const alloc of allocation) {
    const bucketQuestions = matching.filter((q) => q.category === alloc.category);
    selectedPool.push(
      ...allocateQuestionsAcrossTopics(
        bucketQuestions,
        alloc.count,
        config.shuffle,
        seenStats
      )
    );
  }

  let finalQuestions =
    config.shuffle && allocation.length > 1
      ? cryptoShuffle(selectedPool)
      : selectedPool;
  if (
    config.shuffle &&
    allocation.length > 1 &&
    finalQuestions.length >= 2 &&
    seenStats?.lastFirstQuestionId &&
    finalQuestions[0]?.id === seenStats.lastFirstQuestionId
  ) {
    const swapIdx = 1 + Math.floor(cryptoRandomFloat() * (finalQuestions.length - 1));
    finalQuestions = finalQuestions.slice();
    const tmp = finalQuestions[0]!;
    finalQuestions[0] = finalQuestions[swapIdx]!;
    finalQuestions[swapIdx] = tmp;
  }
  const orderedQuestions = finalQuestions.map((q, idx) => ({
    questionNumber: idx + 1,
    question: q,
  }));

  const categories = allocation.map((a) => a.category);
  const totalDurationMinutes =
    config.timingMode === "PER_QUESTION"
      ? Math.max(
          1,
          Math.ceil((orderedQuestions.length * config.perQuestionSeconds) / 60)
        )
      : config.durationMinutes;

  const totalDurationMs =
    config.timingMode === "PER_QUESTION"
      ? orderedQuestions.length * config.perQuestionSeconds * 1000
      : config.durationMinutes * 60 * 1000;

  const now = new Date();
  const serverEndTime = new Date(now.getTime() + totalDurationMs).toISOString();
  const sessionSuffix =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.floor(cryptoRandomFloat() * 1e9).toString(36);
  const sessionId = `drill-${Date.now()}-${sessionSuffix}`;
  const title = buildDrillingTitle(
    categories,
    config.selectedTopicSlugs,
    orderedQuestions.length
  );

  // Tandai sesi aktif sebelumnya sebagai ditinggalkan jika pengguna memulai baru
  db.sessions = db.sessions.map((s) =>
    s.status === "IN_PROGRESS"
      ? {
          ...s,
          status: "ABANDONED",
          submittedAt: s.submittedAt ?? now.toISOString(),
        }
      : s
  );

  const stored: StoredDrillingSession = {
    sessionId,
    title,
    categories,
    selectedTopicSlugs: config.selectedTopicSlugs.slice(),
    timingMode: config.timingMode,
    durationMinutes: totalDurationMinutes,
    perQuestionSeconds: config.perQuestionSeconds,
    status: "IN_PROGRESS",
    startedAt: now.toISOString(),
    serverEndTime,
    submittedAt: null,
    currentIndex: 0,
    questionRefs: orderedQuestions.map((item) => ({
      questionNumber: item.questionNumber,
      questionId: item.question.id,
    })),
    drafts: {},
  };

  db.sessions.unshift(stored);
  saveDrillingDb(db);

  return {
    sessionId,
    title,
    categories,
    selectedTopicSlugs: stored.selectedTopicSlugs,
    timingMode: stored.timingMode,
    durationMinutes: stored.durationMinutes,
    perQuestionSeconds: stored.perQuestionSeconds,
    startedAt: stored.startedAt,
    serverEndTime: stored.serverEndTime,
    serverNow: now.toISOString(),
    currentIndex: 0,
    questions: sanitizeQuestions(orderedQuestions),
    savedAnswers: [],
  };
}

function hydrateSessionQuestions(
  questionRefs: Array<{ questionNumber: number; questionId: string }>
): Array<{ questionNumber: number; question: QuestionRecord }> {
  const byId = new Map(DRILLING_QUESTION_BANK.map((q) => [q.id, q]));
  return questionRefs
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

/** Memulihkan sesi drilling aktif apabila masih dalam rentang waktu. */
export function getActiveDrillingSession(): ActiveDrillingSession | null {
  const db = loadDrillingDb();
  const active = db.sessions.find((s) => s.status === "IN_PROGRESS");
  if (!active) return null;

  if (
    active.timingMode === "TOTAL" &&
    new Date(active.serverEndTime).getTime() <= Date.now()
  ) {
    return null;
  }

  const orderedQuestions = hydrateSessionQuestions(active.questionRefs);
  if (orderedQuestions.length === 0) return null;

  return {
    sessionId: active.sessionId,
    title: active.title,
    categories: active.categories,
    selectedTopicSlugs: active.selectedTopicSlugs,
    timingMode: active.timingMode,
    durationMinutes: active.durationMinutes,
    perQuestionSeconds: active.perQuestionSeconds,
    startedAt: active.startedAt,
    serverEndTime: active.serverEndTime,
    serverNow: new Date().toISOString(),
    currentIndex: Math.min(
      active.currentIndex,
      Math.max(0, orderedQuestions.length - 1)
    ),
    questions: sanitizeQuestions(orderedQuestions),
    savedAnswers: Object.values(active.drafts),
  };
}

/** Menyimpan jawaban sementara dan indeks soal aktif sesi drilling. */
export function syncDrillingDraft(params: {
  sessionId: string;
  questionId: string;
  questionNumber: number;
  option: OptionKey | null;
  isDoubtful: boolean;
  timeSpentSec: number;
  currentIndex?: number;
}) {
  const db = loadDrillingDb();
  const session = db.sessions.find((s) => s.sessionId === params.sessionId);
  if (!session || session.status !== "IN_PROGRESS") return;

  session.drafts[params.questionId] = {
    questionId: params.questionId,
    questionNumber: params.questionNumber,
    option: params.option,
    isDoubtful: params.isDoubtful,
    timeSpentSec: params.timeSpentSec,
    updatedAt: new Date().toISOString(),
  };

  if (typeof params.currentIndex === "number") {
    session.currentIndex = params.currentIndex;
  }
  saveDrillingDb(db);
}

/** Memperbarui indeks soal aktif (mis. saat berpindah di mode per-soal). */
export function updateDrillingIndex(sessionId: string, currentIndex: number) {
  const db = loadDrillingDb();
  const session = db.sessions.find((s) => s.sessionId === sessionId);
  if (!session || session.status !== "IN_PROGRESS") return;
  session.currentIndex = currentIndex;
  saveDrillingDb(db);
}

/** Menandai sesi aktif sebagai ditinggalkan tanpa menghitung skor penuh. */
export function abandonDrillingSession(sessionId: string) {
  const db = loadDrillingDb();
  const session = db.sessions.find((s) => s.sessionId === sessionId);
  if (!session || session.status !== "IN_PROGRESS") return;
  session.status = "ABANDONED";
  session.submittedAt = new Date().toISOString();
  saveDrillingDb(db);
}

function toDrillingResult(session: StoredDrillingSession): DrillingResult | null {
  if (!session.gradedSummary) return null;
  const orderedQuestions = hydrateSessionQuestions(session.questionRefs);
  const questionsById = new Map<string, QuestionRecord>(
    orderedQuestions.map((item) => [item.question.id, item.question])
  );

  const { topicBreakdown, allReviewItems } = buildAnswerReviewAndTopics(
    session.gradedSummary.gradedAnswers,
    questionsById
  );

  return {
    sessionId: session.sessionId,
    title: session.title,
    status: session.status === "ABANDONED" ? "ABANDONED" : "SUBMITTED",
    categories: session.categories,
    selectedTopicSlugs: session.selectedTopicSlugs,
    timingMode: session.timingMode,
    durationMinutes: session.durationMinutes,
    perQuestionSeconds: session.perQuestionSeconds,
    startedAt: session.startedAt,
    submittedAt: session.submittedAt ?? new Date().toISOString(),
    totalQuestions: orderedQuestions.length,
    answeredCount: session.gradedSummary.answeredCount,
    obtainedScore: session.gradedSummary.obtainedScore,
    maxScore: session.gradedSummary.maxScore,
    accuracyPercent: session.gradedSummary.accuracyPercent,
    maxPointCount: session.gradedSummary.maxPointCount,
    totalTimeSpentSec: session.gradedSummary.totalTimeSpentSec,
    avgSecPerQuestion: session.gradedSummary.avgSecPerQuestion,
    idealSecPerQuestion: IDEAL_SEC_PER_QUESTION,
    topicBreakdown,
    answers: allReviewItems,
  };
}

/** Menyelesaikan sesi drilling dan menghitung skor serta pembahasan. */
export function submitDrillingSession(
  sessionId: string,
  fallbackAnswers?: Array<{
    questionId: string;
    questionNumber: number;
    option: OptionKey | null;
    isDoubtful: boolean;
    timeSpentSec: number;
  }>
): DrillingResult {
  const db = loadDrillingDb();
  const idx = db.sessions.findIndex((s) => s.sessionId === sessionId);
  if (idx < 0) {
    throw new Error("Sesi drilling tidak ditemukan.");
  }

  const session = db.sessions[idx]!;
  if (session.status === "SUBMITTED" && session.gradedSummary) {
    const existingResult = toDrillingResult(session);
    if (existingResult) return existingResult;
  }

  const orderedQuestions = hydrateSessionQuestions(session.questionRefs);
  const draftMap = new Map<string, DraftAnswer>(Object.entries(session.drafts));

  if (fallbackAnswers) {
    const nowIso = new Date().toISOString();
    for (const ans of fallbackAnswers) {
      draftMap.set(ans.questionId, {
        questionId: ans.questionId,
        questionNumber: ans.questionNumber,
        option: ans.option,
        isDoubtful: ans.isDoubtful,
        timeSpentSec: ans.timeSpentSec,
        updatedAt: nowIso,
      });
    }
  }

  const graded = gradeExamAnswers(
    orderedQuestions,
    Array.from(draftMap.values())
  );
  const maxScore = orderedQuestions.length * 5;
  const accuracyPercent =
    maxScore > 0 ? Number(((graded.totalScore / maxScore) * 100).toFixed(1)) : 0;
  const maxPointCount = graded.gradedAnswers.filter(
    (g) => g.awardedScore === 5
  ).length;
  const avgSecPerQuestion =
    orderedQuestions.length > 0
      ? Number((graded.totalTimeSpentSec / orderedQuestions.length).toFixed(1))
      : 0;

  session.status = "SUBMITTED";
  session.submittedAt = new Date().toISOString();
  session.gradedSummary = {
    answeredCount: graded.answeredCount,
    obtainedScore: graded.totalScore,
    maxScore,
    accuracyPercent,
    maxPointCount,
    totalTimeSpentSec: graded.totalTimeSpentSec,
    avgSecPerQuestion,
    gradedAnswers: graded.gradedAnswers,
  };

  db.sessions[idx] = session;
  saveDrillingDb(db);

  return toDrillingResult(session)!;
}

/** Mengambil daftar riwayat sesi drilling dari penyimpanan lokal. */
export function listDrillingHistory(): DrillingHistoryItem[] {
  const db = loadDrillingDb();
  return db.sessions
    .slice()
    .sort(
      (a, b) =>
        new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    )
    .map((s) => ({
      sessionId: s.sessionId,
      title: s.title,
      status: s.status,
      categories: s.categories,
      selectedTopicSlugs: s.selectedTopicSlugs,
      timingMode: s.timingMode,
      durationMinutes: s.durationMinutes,
      perQuestionSeconds: s.perQuestionSeconds,
      totalQuestions: s.questionRefs.length,
      answeredCount: s.gradedSummary?.answeredCount ?? Object.keys(s.drafts).length,
      obtainedScore: s.gradedSummary?.obtainedScore ?? 0,
      maxScore: s.gradedSummary?.maxScore ?? s.questionRefs.length * 5,
      accuracyPercent: s.gradedSummary?.accuracyPercent ?? 0,
      avgSecPerQuestion: s.gradedSummary?.avgSecPerQuestion ?? 0,
      startedAt: s.startedAt,
      submittedAt: s.submittedAt,
    }));
}

/** Memuat kembali detail hasil & pembahasan sesi drilling yang telah dikumpulkan. */
export function getDrillingResult(sessionId: string): DrillingResult | null {
  const cached = remoteDrillingResultCache.get(sessionId);
  if (cached) return cached;
  const db = loadDrillingDb();
  const session = db.sessions.find((s) => s.sessionId === sessionId);
  if (!session) return null;
  return toDrillingResult(session);
}

/**
 * Adapter Async Supabase (untuk Vercel Serverless & Supabase Postgres).
 * Tetap jatuh kembali mulus ke penyimpanan lokal bila offline / GitHub Pages.
 */
export async function fetchDrillingCurriculumMeta(): Promise<DrillingCurriculumMetaResponse> {
  if (await hasPersistentApi()) {
    const remote = await tryApiFetch<DrillingCurriculumMetaResponse>(
      "/api/drilling?action=meta"
    );
    if (remote?.categories?.length) {
      remoteDrillingMetaCache = remote;
      return remote;
    }
  }
  const categories = getDrillingCurriculumMeta();
  const topicCounts = getTopicQuestionCountMap();
  return {
    categories,
    topicCounts,
    totalQuestions: categories.reduce((sum, c) => sum + c.questionCount, 0),
  };
}

export async function fetchActiveDrillingSession(): Promise<ActiveDrillingSession | null> {
  if (await hasPersistentApi()) {
    const remote = await tryApiFetch<{ session: ActiveDrillingSession | null }>(
      "/api/drilling?action=active"
    );
    if (remote && remote.session !== undefined) {
      return remote.session ?? getActiveDrillingSession();
    }
  }
  return getActiveDrillingSession();
}

export async function startDrillingSessionAsync(
  config: DrillingConfig & { preview?: boolean }
): Promise<ActiveDrillingSession> {
  if (await hasPersistentApi()) {
    const remote = await requestApiJson<ActiveDrillingSession>("/api/drilling", {
      method: "POST",
      body: JSON.stringify({ action: "start", ...config }),
    });
    if (remote?.sessionId) {
      return remote;
    }
  }
  const { isPreview } = await consumeLocalDrillingEntitlementIfNeeded(
    Boolean(config.preview)
  );
  const localConfig = isPreview
    ? {
        ...config,
        questionCount: Math.min(Math.max(config.questionCount, 3), 5),
      }
    : config;
  const session = startDrillingSession(localConfig);
  return isPreview
    ? {
        ...session,
        title: `Preview Drilling (${session.questions.length} Soal)`,
        isPreview: true,
      }
    : session;
}

export async function syncDrillingDraftAsync(params: {
  sessionId: string;
  questionId: string;
  questionNumber: number;
  option: OptionKey | null;
  isDoubtful: boolean;
  timeSpentSec: number;
  currentIndex?: number;
}): Promise<void> {
  syncDrillingDraft(params);
  if (await hasPersistentApi()) {
    await tryApiFetch("/api/drilling", {
      method: "POST",
      body: JSON.stringify({ action: "sync", ...params }),
    });
  }
}

export async function updateDrillingIndexAsync(
  sessionId: string,
  currentIndex: number
): Promise<void> {
  updateDrillingIndex(sessionId, currentIndex);
  if (await hasPersistentApi()) {
    await tryApiFetch("/api/drilling", {
      method: "POST",
      body: JSON.stringify({ action: "index", sessionId, currentIndex }),
    });
  }
}

export async function abandonDrillingSessionAsync(
  sessionId: string
): Promise<void> {
  abandonDrillingSession(sessionId);
  if (await hasPersistentApi()) {
    await tryApiFetch("/api/drilling", {
      method: "POST",
      body: JSON.stringify({ action: "abandon", sessionId }),
    });
  }
}

export async function submitDrillingSessionAsync(
  sessionId: string,
  finalAnswers?: Array<{
    questionId: string;
    questionNumber: number;
    option: OptionKey | null;
    isDoubtful: boolean;
    timeSpentSec: number;
  }>
): Promise<DrillingResult> {
  if (await hasPersistentApi()) {
    const remote = await tryApiFetch<DrillingResult>("/api/drilling", {
      method: "POST",
      body: JSON.stringify({
        action: "submit",
        sessionId,
        answers: finalAnswers ?? [],
      }),
    });
    if (remote?.sessionId) {
      remoteDrillingResultCache.set(remote.sessionId, remote);
      return remote;
    }
  }
  return submitDrillingSession(sessionId, finalAnswers);
}

export async function fetchDrillingHistory(): Promise<DrillingHistoryItem[]> {
  if (await hasPersistentApi()) {
    const remote = await tryApiFetch<{ items: DrillingHistoryItem[] }>(
      "/api/drilling?action=history"
    );
    if (remote?.items) {
      const local = listDrillingHistory();
      const remoteIds = new Set(remote.items.map((i) => i.sessionId));
      const extras = local.filter((l) => !remoteIds.has(l.sessionId));
      return [...remote.items, ...extras].sort(
        (a, b) =>
          new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
    }
  }
  return listDrillingHistory();
}

export async function fetchDrillingResult(
  sessionId: string
): Promise<DrillingResult | null> {
  const local = getDrillingResult(sessionId);
  if (local) return local;
  if (await hasPersistentApi()) {
    const remote = await tryApiFetch<DrillingResult>(
      `/api/drilling?action=result&sessionId=${encodeURIComponent(sessionId)}`
    );
    if (remote?.sessionId) {
      remoteDrillingResultCache.set(remote.sessionId, remote);
      return remote;
    }
  }
  return null;
}
