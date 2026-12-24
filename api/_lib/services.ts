import { z } from 'zod';
import { DEMO_USER_ID } from '../../src/data/seed-data.js';
import type {
  AnalyticsResponse,
  AnswerReviewFilter,
  FormationsQueryParams,
  FormationsResponse,
  PinFormationResponse,
  RegulationsResponse,
  SanitizedQuestion,
  StartExamResponse,
  SubmitExamResponse,
  SyncAnswerResponse,
  UpdateProfileTrackResponse,
} from '../../src/types/api.js';
import type {
  DraftAnswer,
  QuestionRecord,
} from '../../src/types/domain.js';
import { getExamCache, type ExamCacheAdapter } from './cache.js';
import { getRepository, type AppRepository } from './repository.js';
import {
  buildAnalyticsPayload,
  evaluatePassingGrade,
  gradeExamAnswers,
  NETWORK_GRACE_MS,
} from './scoring.js';

export class DomainApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code:
      | 'VALIDATION_ERROR'
      | 'UNAUTHORIZED'
      | 'NOT_FOUND'
      | 'EXAM_EXPIRED'
      | 'ATTEMPT_ALREADY_SUBMITTED'
      | 'PIN_LIMIT_REACHED'
      | 'CONFLICT'
      | 'INTERNAL_ERROR',
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'DomainApiError';
  }
}

const trackEnum = z.enum([
  'UMUM',
  'CUM_LAUDE',
  'DIASPORA',
  'DISABILITY_GENERAL',
  'DISABILITY_NETRA',
  'PUTRA_PAPUA_DAERAH_TERTINGGAL',
]);

const optionEnum = z.enum(['A', 'B', 'C', 'D', 'E']);

export const updateProfileTrackSchema = z.object({
  userId: z.string().min(1).optional(),
  selectedTrack: trackEnum,
  educationLevel: z.enum(['SMA_SMK', 'D3', 'D4_S1', 'S2']).optional(),
  major: z.string().min(2).max(120).optional(),
});

export const startExamSchema = z.object({
  packageId: z.string().min(1, 'packageId wajib diisi'),
  userId: z.string().min(1).optional(),
});

export const syncAnswerSchema = z.object({
  attemptId: z.string().min(1),
  questionId: z.string().min(1),
  questionNumber: z.number().int().min(1).max(110).optional(),
  option: optionEnum.nullable(),
  isDoubtful: z.boolean(),
  timeSpentSec: z.number().int().min(0).max(10800),
});

export const submitExamSchema = z.object({
  attemptId: z.string().min(1),
  packageId: z.string().min(1).optional(),
  appliedTrack: trackEnum.optional(),
  startedAt: z.string().optional(),
  serverEndTime: z.string().optional(),
  durationMinutes: z.number().int().min(1).max(300).optional(),
  fallbackAnswers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        option: optionEnum.nullable(),
        isDoubtful: z.boolean(),
        timeSpentSec: z.number().int().min(0).max(10800),
      })
    )
    .optional(),
});

export const formationsQuerySchema = z.object({
  edu: z.enum(['SMA_SMK', 'D3', 'D4_S1', 'S2']).optional(),
  major: z.string().optional(),
  institution: z.string().optional(),
  institutionType: z
    .enum(['KEMENTERIAN', 'LEMBAGA', 'PEMDA_PROV', 'PEMDA_KAB_KOTA'])
    .optional(),
  type: z
    .enum(['UMUM', 'CUMLAUDE', 'DIASPORA', 'DISABILITAS', 'PUTRA_PAPUA'])
    .optional(),
  province: z.string().optional(),
  salaryMin: z.coerce.number().int().nonnegative().optional(),
  salaryMax: z.coerce.number().int().nonnegative().optional(),
  sortBy: z
    .enum(['tightening_desc', 'tightening_asc', 'quota_desc', 'salary_desc'])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const pinFormationSchema = z.object({
  userId: z.string().min(1).optional(),
  formationId: z.string().min(1),
  isPrimary: z.boolean().optional().default(false),
});

export interface ServiceDeps {
  repo?: AppRepository;
  cache?: ExamCacheAdapter;
  now?: () => Date;
}

async function resolveDeps(deps?: ServiceDeps) {
  return {
    repo: deps?.repo ?? (await getRepository()),
    cache: deps?.cache ?? getExamCache(),
    now: deps?.now ?? (() => new Date()),
  };
}

function sanitizeQuestionsForExam(
  items: Array<{ questionNumber: number; question: QuestionRecord }>
): SanitizedQuestion[] {
  return items.map(({ questionNumber, question }) => ({
    id: question.id,
    questionNumber,
    category: question.category,
    topicSlug: question.topicSlug,
    topicName: question.topicName,
    subTopicTag: question.subTopicTag,
    questionText: question.questionText,
    imageUrl: question.imageUrl ?? null,
    options: question.options.map((opt) => ({
      key: opt.optionKey,
      text: opt.optionText,
      imageUrl: opt.imageUrl ?? null,
    })),
  }));
}

export async function getRegulationsService(
  fiscalYear = 2026,
  deps?: ServiceDeps
): Promise<RegulationsResponse> {
  const { repo } = await resolveDeps(deps);
  const regulations = await repo.getRegulations(fiscalYear);
  return { fiscalYear, regulations };
}

export async function updateProfileTrackService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<UpdateProfileTrackResponse> {
  const parsed = updateProfileTrackSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Input profil tidak valid', parsed.error.flatten());
  }

  const { repo } = await resolveDeps(deps);
  const userId = parsed.data.userId ?? DEMO_USER_ID;

  const regulation = await repo.getRegulationByTrack(parsed.data.selectedTrack);
  if (!regulation) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Regulasi jalur seleksi tidak ditemukan');
  }

  const updated = await repo.updateUserProfile(userId, {
    selectedTrack: parsed.data.selectedTrack,
    educationLevel: parsed.data.educationLevel,
    major: parsed.data.major,
  });

  if (!updated) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Profil pengguna tidak ditemukan');
  }

  return {
    userId: updated.id,
    selectedTrack: updated.selectedTrack,
    appliedRegulation: regulation,
    onboardingCompleted: updated.onboardingCompleted,
  };
}

export async function getMaterialsService(
  params?: { category?: 'TWK' | 'TIU' | 'TKP'; topicSlug?: string },
  deps?: ServiceDeps
) {
  const { repo } = await resolveDeps(deps);
  const [topics, materials] = await Promise.all([
    repo.getTopics(params?.category),
    repo.getMaterials(params),
  ]);
  return { topics, materials };
}

export async function startExamService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<StartExamResponse> {
  const parsed = startExamSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Parameter mulai ujian tidak valid', parsed.error.flatten());
  }

  const { repo, cache, now } = await resolveDeps(deps);
  const userId = parsed.data.userId ?? DEMO_USER_ID;

  const [user, pkgBundle] = await Promise.all([
    repo.getUserById(userId),
    repo.getPackageWithQuestions(parsed.data.packageId),
  ]);

  if (!user) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Pengguna tidak ditemukan');
  }
  if (!pkgBundle) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Paket tryout tidak ditemukan');
  }

  const regulation = await repo.getRegulationByTrack(user.selectedTrack);
  if (!regulation) {
    throw new DomainApiError(500, 'INTERNAL_ERROR', 'Regulasi ujian aktif tidak tersedia');
  }

  const existingActive = await repo.findActiveAttempt(userId, pkgBundle.examPackage.id);
  const currentNow = now();

  // Jika masih ada sesi berjalan dan belum melewati batas akhir server, pulihkan sesi!
  if (
    existingActive &&
    currentNow.getTime() <= Date.parse(existingActive.serverEndTime) + NETWORK_GRACE_MS
  ) {
    const savedAnswers = await cache.getDraftAnswers(existingActive.id);
    return {
      attemptId: existingActive.id,
      packageId: pkgBundle.examPackage.id,
      packageTitle: pkgBundle.examPackage.title,
      mode: pkgBundle.examPackage.mode,
      status: existingActive.status,
      appliedTrack: existingActive.appliedTrack,
      durationMinutes: existingActive.durationMinutes,
      startedAt: existingActive.startedAt,
      serverEndTime: existingActive.serverEndTime,
      serverNow: currentNow.toISOString(),
      resumed: true,
      regulation: {
        label: regulation.label,
        pgTwk: regulation.pgTwk,
        pgTiu: regulation.pgTiu,
        pgTkp: regulation.pgTkp,
        pgTotalMin: regulation.pgTotalMin,
      },
      questions: sanitizeQuestionsForExam(pkgBundle.questions),
      savedAnswers,
    };
  }

  const startedAt = currentNow.toISOString();
  const serverEndTime = new Date(
    currentNow.getTime() + regulation.durationMinutes * 60_000
  ).toISOString();

  const attempt = await repo.createAttempt({
    userId,
    packageId: pkgBundle.examPackage.id,
    regulationId: regulation.id,
    appliedTrack: user.selectedTrack,
    durationMinutes: regulation.durationMinutes,
    startedAt,
    serverEndTime,
  });

  return {
    attemptId: attempt.id,
    packageId: pkgBundle.examPackage.id,
    packageTitle: pkgBundle.examPackage.title,
    mode: pkgBundle.examPackage.mode,
    status: attempt.status,
    appliedTrack: attempt.appliedTrack,
    durationMinutes: attempt.durationMinutes,
    startedAt: attempt.startedAt,
    serverEndTime: attempt.serverEndTime,
    serverNow: startedAt,
    resumed: false,
    regulation: {
      label: regulation.label,
      pgTwk: regulation.pgTwk,
      pgTiu: regulation.pgTiu,
      pgTkp: regulation.pgTkp,
      pgTotalMin: regulation.pgTotalMin,
    },
    questions: sanitizeQuestionsForExam(pkgBundle.questions),
    savedAnswers: [],
  };
}

export async function syncAnswerService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<SyncAnswerResponse> {
  const parsed = syncAnswerSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Payload jawaban tidak valid', parsed.error.flatten());
  }

  const { repo, cache, now } = await resolveDeps(deps);
  const attempt = await repo.getAttemptById(parsed.data.attemptId);
  if (!attempt) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Sesi ujian tidak ditemukan');
  }
  if (attempt.status !== 'IN_PROGRESS') {
    throw new DomainApiError(409, 'ATTEMPT_ALREADY_SUBMITTED', 'Sesi ujian sudah diselesaikan');
  }

  const currentMs = now().getTime();
  const serverEndMs = Date.parse(attempt.serverEndTime);
  if (currentMs > serverEndMs + NETWORK_GRACE_MS) {
    throw new DomainApiError(
      410,
      'EXAM_EXPIRED',
      'Waktu ujian telah habis melebihi batas toleransi server'
    );
  }

  const draft: DraftAnswer = {
    questionId: parsed.data.questionId,
    questionNumber: parsed.data.questionNumber ?? 1,
    option: parsed.data.option,
    isDoubtful: parsed.data.isDoubtful,
    timeSpentSec: parsed.data.timeSpentSec,
    updatedAt: new Date(currentMs).toISOString(),
  };

  const ttlSeconds = Math.max(3600, attempt.durationMinutes * 60 + 86400);
  await cache.setDraftAnswer(attempt.id, draft, ttlSeconds);

  return {
    attemptId: attempt.id,
    questionId: parsed.data.questionId,
    syncedAt: draft.updatedAt,
    serverRemainingSec: Math.max(0, Math.floor((serverEndMs - currentMs) / 1000)),
    storageBackend: cache.backend,
  };
}

export async function submitExamService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<SubmitExamResponse> {
  const parsed = submitExamSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Payload submit tidak valid', parsed.error.flatten());
  }

  const { repo, cache, now } = await resolveDeps(deps);
  let attempt = await repo.getAttemptById(parsed.data.attemptId);

  // Pada mode lokal stateless (mis. Vercel serverless tanpa DATABASE_URL),
  // fungsi submit berjalan pada instance terpisah dari start sehingga attempt di
  // memori belum ada. Bila konteks paket disertakan, rekonstruksi sesi agar
  // penilaian jawaban tetap diproses oleh server tanpa gagal 404.
  if (!attempt && repo.mode === 'local' && parsed.data.packageId) {
    const [pkgForRecovery, regForRecovery] = await Promise.all([
      repo.getPackageWithQuestions(parsed.data.packageId),
      repo.getRegulationByTrack(parsed.data.appliedTrack ?? 'UMUM'),
    ]);
    if (pkgForRecovery && regForRecovery) {
      const startedAt = parsed.data.startedAt ?? now().toISOString();
      const durationMinutes =
        parsed.data.durationMinutes ?? regForRecovery.durationMinutes;
      const serverEndTime =
        parsed.data.serverEndTime ??
        new Date(Date.parse(startedAt) + durationMinutes * 60_000).toISOString();
      attempt = await repo.createAttempt({
        userId: DEMO_USER_ID,
        packageId: pkgForRecovery.examPackage.id,
        regulationId: regForRecovery.id,
        appliedTrack: regForRecovery.track,
        durationMinutes,
        startedAt,
        serverEndTime,
      });
    }
  }

  if (!attempt) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Sesi ujian tidak ditemukan');
  }
  if (attempt.status !== 'IN_PROGRESS') {
    throw new DomainApiError(
      409,
      'ATTEMPT_ALREADY_SUBMITTED',
      'Sesi ujian ini sudah disubmit sebelumnya'
    );
  }

  const [pkgBundle, regulation, cachedDrafts] = await Promise.all([
    repo.getPackageWithQuestions(attempt.packageId),
    repo.getRegulationByTrack(attempt.appliedTrack),
    cache.getDraftAnswers(attempt.id),
  ]);

  if (!pkgBundle || !regulation) {
    throw new DomainApiError(500, 'INTERNAL_ERROR', 'Data paket atau regulasi ujian tidak lengkap');
  }

  // Gabungkan fallbackAnswers dari localStorage (jika jaringan sempat putus) dengan cache Redis.
  // Cache Redis lebih diprioritaskan jika timestamp lebih baru; fallback mengisi kekosongan.
  const mergedMap = new Map<string, DraftAnswer>();
  for (const fb of parsed.data.fallbackAnswers ?? []) {
    mergedMap.set(fb.questionId, {
      questionId: fb.questionId,
      questionNumber: 0,
      option: fb.option,
      isDoubtful: fb.isDoubtful,
      timeSpentSec: fb.timeSpentSec,
      updatedAt: attempt.startedAt,
    });
  }
  for (const cached of cachedDrafts) {
    mergedMap.set(cached.questionId, cached);
  }

  const grading = gradeExamAnswers(
    pkgBundle.questions,
    Array.from(mergedMap.values())
  );
  const pgCheck = evaluatePassingGrade(grading, regulation);
  const submittedAt = now().toISOString();

  try {
    await repo.completeAttempt({
      attemptId: attempt.id,
      submittedAt,
      scoreTwk: grading.scoreTwk,
      scoreTiu: grading.scoreTiu,
      scoreTkp: grading.scoreTkp,
      totalScore: grading.totalScore,
      isPassedTwk: pgCheck.isPassedTwk,
      isPassedTiu: pgCheck.isPassedTiu,
      isPassedTkp: pgCheck.isPassedTkp,
      isPassedPg: pgCheck.isPassedPg,
      answeredCount: grading.answeredCount,
      totalTimeSpentSec: grading.totalTimeSpentSec,
      gradedAnswers: grading.gradedAnswers,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ATTEMPT_ALREADY_SUBMITTED') {
      throw new DomainApiError(409, 'ATTEMPT_ALREADY_SUBMITTED', 'Sesi ujian sudah disubmit');
    }
    throw err;
  }

  await cache.clearDraftAnswers(attempt.id);

  return {
    attemptId: attempt.id,
    status: 'SUBMITTED',
    submittedAt,
    appliedTrack: attempt.appliedTrack,
    scoreTwk: grading.scoreTwk,
    scoreTiu: grading.scoreTiu,
    scoreTkp: grading.scoreTkp,
    totalScore: grading.totalScore,
    maxScores: {
      twk: 150,
      tiu: 175,
      tkp: 225,
      total: 550,
    },
    passingGradeCheck: {
      pgTwk: regulation.pgTwk,
      pgTiu: regulation.pgTiu,
      pgTkp: regulation.pgTkp,
      pgTotalMin: regulation.pgTotalMin,
      ...pgCheck,
    },
    answeredCount: grading.answeredCount,
    totalQuestions: pkgBundle.questions.length,
    totalTimeSpentSec: grading.totalTimeSpentSec,
  };
}

export async function getAnalyticsService(
  attemptId: string,
  filter: AnswerReviewFilter = 'ALL',
  deps?: ServiceDeps
): Promise<AnalyticsResponse> {
  const { repo } = await resolveDeps(deps);
  const attempt = await repo.getAttemptById(attemptId);
  if (!attempt) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Hasil tryout tidak ditemukan');
  }
  if (attempt.status === 'IN_PROGRESS') {
    throw new DomainApiError(
      409,
      'CONFLICT',
      'Analisa baru tersedia setelah sesi tryout diselesaikan'
    );
  }

  const [pkgBundle, answers, pinnedFormations] = await Promise.all([
    repo.getPackageWithQuestions(attempt.packageId),
    repo.getAttemptAnswers(attempt.id),
    repo.getPinnedFormations(attempt.userId),
  ]);

  if (!pkgBundle) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Paket soal tryout tidak ditemukan');
  }

  const snapshots = await repo.getRankingSnapshots(
    attempt.packageId,
    pinnedFormations.map((p) => p.formation.id)
  );

  const questionsById = new Map<string, QuestionRecord>();
  for (const item of pkgBundle.questions) {
    questionsById.set(item.question.id, item.question);
  }

  return buildAnalyticsPayload({
    attempt,
    examPackage: pkgBundle.examPackage,
    answers,
    questionsById,
    pinnedFormations,
    rankingSnapshots: snapshots,
    filter,
  });
}

export async function getFormationsService(
  rawQuery: Record<string, unknown>,
  deps?: ServiceDeps
): Promise<FormationsResponse> {
  const parsed = formationsQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Parameter pencarian formasi tidak valid', parsed.error.flatten());
  }

  const { repo } = await resolveDeps(deps);
  const query: FormationsQueryParams = parsed.data;
  const { items, totalItems } = await repo.searchFormations(query);
  const limit = parsed.data.limit;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  return {
    items,
    pagination: {
      page: parsed.data.page,
      limit,
      totalItems,
      totalPages,
    },
  };
}

export async function pinFormationService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<PinFormationResponse> {
  const parsed = pinFormationSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Data pin formasi tidak valid', parsed.error.flatten());
  }

  const { repo } = await resolveDeps(deps);
  const userId = parsed.data.userId ?? DEMO_USER_ID;

  const formation = await repo.getFormationById(parsed.data.formationId);
  if (!formation) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Formasi tidak ditemukan');
  }

  try {
    const pinned = await repo.pinFormation(
      userId,
      parsed.data.formationId,
      parsed.data.isPrimary
    );
    return {
      pinned: pinned.map((p) => ({
        slotOrder: p.pin.slotOrder,
        isPrimary: p.pin.isPrimary,
        formation: p.formation,
      })),
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'PIN_LIMIT_REACHED') {
      throw new DomainApiError(
        409,
        'PIN_LIMIT_REACHED',
        'Maksimal 1 formasi utama dan 2 formasi pembanding (total 3) yang dapat di-pin'
      );
    }
    throw err;
  }
}

export async function unpinFormationService(
  formationId: string,
  userId = DEMO_USER_ID,
  deps?: ServiceDeps
): Promise<PinFormationResponse> {
  if (!formationId) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'formationId wajib diisi');
  }
  const { repo } = await resolveDeps(deps);
  const pinned = await repo.unpinFormation(userId, formationId);
  return {
    pinned: pinned.map((p) => ({
      slotOrder: p.pin.slotOrder,
      isPrimary: p.pin.isPrimary,
      formation: p.formation,
    })),
  };
}
