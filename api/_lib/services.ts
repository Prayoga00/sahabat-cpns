import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { DEMO_USER_ID } from '../../src/data/seed-data.js';
import type {
  AnalyticsResponse,
  AnswerReviewFilter,
  AuthLoginOutcome,
  AuthMfaEnrollResponse,
  AuthOAuthUrlResponse,
  AuthSessionResponse,
  AuthSuccessResponse,
  CreateTransactionResponse,
  EntitlementsResponse,
  FormationsQueryParams,
  FormationsResponse,
  PaymentWebhookResponse,
  PinFormationResponse,
  RegulationsResponse,
  SanitizedQuestion,
  StartExamResponse,
  SubmitExamResponse,
  SyncAnswerResponse,
  UnlockPackageResponse,
  UpdateProfileTrackResponse,
} from '../../src/types/api.js';
import type {
  DraftAnswer,
  ExamAttemptRecord,
  ExamPackageRecord,
  ExamRegulationRecord,
  PackageBillingCode,
  QuestionRecord,
  TestCategory,
  UserProfileRecord,
} from '../../src/types/domain.js';
import type {
  ActiveDrillingSession,
  DrillingCategoryMeta,
  DrillingCategorySummary,
  DrillingCurriculumMetaResponse,
  DrillingGradedSummary,
  DrillingHistoryItem,
  DrillingResult,
  StoredDrillingSession,
} from '../../src/types/drilling.js';
import {
  BILLING_BY_CODE,
  BILLING_CATALOG,
  buildQrisPayloadString,
  GOPAY_MERCHANT_QRIS_META,
  GOPAY_MERCHANT_STATIC_QRIS,
} from './billing-catalog.js';
import { getExamCache, type ExamCacheAdapter } from './cache.js';
import {
  buildDrillingSeenStats,
  selectDrillingQuestionsStratified,
} from './drilling-selector.js';
import { getRepository, type AppRepository, type DrillingPoolQuestionMeta } from './repository.js';
import {
  buildAnalyticsPayload,
  buildAnswerReviewAndTopics,
  evaluatePassingGrade,
  gradeExamAnswers,
  IDEAL_SEC_PER_QUESTION,
  NETWORK_GRACE_MS,
} from './scoring.js';
import { renderQrDataUrl } from './totp.js';

export class DomainApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code:
      | 'VALIDATION_ERROR'
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'PAYMENT_REQUIRED'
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
  consumeQuota: z.boolean().optional().default(false),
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
  actorUserId?: string;
  lockTiuWhenAnonymous?: boolean;
}

const registerAuthSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(120),
  username: z
    .string()
    .trim()
    .min(3, 'Username minimal 3 karakter')
    .max(40, 'Username maksimal 40 karakter')
    .regex(/^[a-zA-Z0-9._]+$/, 'Username hanya boleh berisi huruf, angka, titik, atau underscore')
    .optional()
    .or(z.literal('')),
  phoneNumber: z
    .string()
    .trim()
    .max(24, 'Nomor HP maksimal 24 karakter')
    .optional()
    .or(z.literal('')),
  email: z.string().trim().email('Masukkan alamat email yang valid').max(180),
  password: z
    .string()
    .min(8, 'Kata sandi minimal 8 karakter')
    .max(128, 'Kata sandi maksimal 128 karakter'),
  educationLevel: z.enum(['SMA_SMK', 'D3', 'D4_S1', 'S2']).optional(),
  major: z.string().trim().min(2).max(120).optional(),
});

const loginAuthSchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang valid').max(180),
  password: z.string().min(1, 'Kata sandi wajib diisi').max(128),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang valid').max(180),
});

function assertOwnership(ownerUserId: string, actorUserId?: string): void {
  if (actorUserId && ownerUserId !== actorUserId) {
    throw new DomainApiError(
      403,
      'FORBIDDEN',
      'Anda tidak memiliki akses ke sesi milik akun lain'
    );
  }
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
  const [topics, rawMaterials] = await Promise.all([
    repo.getTopics(params?.category),
    repo.getMaterials(params),
  ]);

  let enforceTiuLock = false;
  if (deps?.actorUserId) {
    const entitlement = await repo.getUserEntitlement(deps.actorUserId);
    enforceTiuLock = !entitlement.hasAllAccess;
  } else if (deps?.lockTiuWhenAnonymous) {
    enforceTiuLock = true;
  }

  const materials = rawMaterials.map((m) => {
    if (enforceTiuLock && m.category === 'TIU') {
      return {
        ...m,
        contentMarkdown: '',
        cheatsheetMarkdown: '',
        isLocked: true,
      };
    }
    return {
      ...m,
      isLocked: false,
    };
  });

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
    const [cachedDrafts, dbDrafts] = await Promise.all([
      cache.getDraftAnswers(existingActive.id),
      repo.getDraftAnswers(existingActive.id),
    ]);
    const mergedMap = new Map<string, DraftAnswer>();
    for (const d of dbDrafts) mergedMap.set(d.questionId, d);
    for (const c of cachedDrafts) {
      const prev = mergedMap.get(c.questionId);
      if (!prev || Date.parse(c.updatedAt) >= Date.parse(prev.updatedAt)) {
        mergedMap.set(c.questionId, c);
      }
    }
    const savedAnswers = Array.from(mergedMap.values()).sort(
      (a, b) => a.questionNumber - b.questionNumber
    );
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

  // Validasi entitlement paket TO: Paket #1 gratis untuk user login; Paket #2+ perlu All-Access, sudah terbuka, atau klaim 1 kuota TO
  const pkg = pkgBundle.examPackage;
  const isFreePkg = Boolean(pkg.isFree) || pkg.code === 'SKD-2026-PART-01';
  if (!isFreePkg) {
    const ent = await repo.getUserEntitlement(userId);
    const isUnlocked = ent.hasAllAccess || ent.unlockedPackageIds.includes(pkg.id);
    if (!isUnlocked) {
      if (parsed.data.consumeQuota && ent.tryoutQuota > 0) {
        const claim = await repo.claimTryoutPackageQuota(userId, pkg.id);
        if (!claim.unlocked) {
          throw new DomainApiError(
            403,
            'PAYMENT_REQUIRED',
            'Kuota paket Try Out Anda tidak mencukupi untuk membuka paket ini.',
            {
              lockType: 'TRYOUT_PACKAGE',
              packageId: pkg.id,
              packageCode: pkg.code,
              packageTitle: pkg.title,
              tryoutQuota: claim.entitlement.tryoutQuota,
              canUseQuota: false,
            }
          );
        }
      } else {
        throw new DomainApiError(
          403,
          'PAYMENT_REQUIRED',
          ent.tryoutQuota > 0
            ? `Paket "${pkg.title}" masih terkunci. Pakai 1 kuota Try Out (${ent.tryoutQuota} tersedia) atau upgrade All-Access.`
            : `Paket "${pkg.title}" masih terkunci. Beli Satuan 1 Paket, Bundling, atau Paket Lengkap All-Access untuk membukanya.`,
          {
            lockType: 'TRYOUT_PACKAGE',
            packageId: pkg.id,
            packageCode: pkg.code,
            packageTitle: pkg.title,
            tryoutQuota: ent.tryoutQuota,
            canUseQuota: ent.tryoutQuota > 0,
          }
        );
      }
    }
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
  assertOwnership(attempt.userId, deps?.actorUserId);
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
  await Promise.all([
    cache.setDraftAnswer(attempt.id, draft, ttlSeconds),
    repo.upsertDraftAnswer(attempt.id, draft),
  ]);

  return {
    attemptId: attempt.id,
    questionId: parsed.data.questionId,
    syncedAt: draft.updatedAt,
    serverRemainingSec: Math.max(0, Math.floor((serverEndMs - currentMs) / 1000)),
    storageBackend:
      cache.backend === 'redis'
        ? 'redis'
        : repo.mode !== 'local'
          ? 'database'
          : 'memory',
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
  assertOwnership(attempt.userId, deps?.actorUserId);
  if (attempt.status !== 'IN_PROGRESS') {
    throw new DomainApiError(
      409,
      'ATTEMPT_ALREADY_SUBMITTED',
      'Sesi ujian ini sudah disubmit sebelumnya'
    );
  }

  const [pkgBundle, regulation, cachedDrafts, dbDrafts] = await Promise.all([
    repo.getPackageWithQuestions(attempt.packageId),
    repo.getRegulationByTrack(attempt.appliedTrack),
    cache.getDraftAnswers(attempt.id),
    repo.getDraftAnswers(attempt.id),
  ]);

  if (!pkgBundle || !regulation) {
    throw new DomainApiError(500, 'INTERNAL_ERROR', 'Data paket atau regulasi ujian tidak lengkap');
  }

  // Gabungkan fallbackAnswers (browser), draft Postgres, dan cache Redis.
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
  for (const dbd of dbDrafts) {
    mergedMap.set(dbd.questionId, dbd);
  }
  for (const cached of cachedDrafts) {
    const prev = mergedMap.get(cached.questionId);
    if (!prev || Date.parse(cached.updatedAt) >= Date.parse(prev.updatedAt)) {
      mergedMap.set(cached.questionId, cached);
    }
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
  assertOwnership(attempt.userId, deps?.actorUserId);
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

  const entitlement = await repo.getUserEntitlement(attempt.userId);
  const pkg = pkgBundle.examPackage;
  const isReviewUnlocked =
    Boolean(pkg.isFree) ||
    pkg.code === 'SKD-2026-PART-01' ||
    entitlement.hasAllAccess ||
    entitlement.unlockedPackageIds.includes(pkg.id);

  const payload = buildAnalyticsPayload({
    attempt,
    examPackage: pkg,
    answers,
    questionsById,
    pinnedFormations,
    rankingSnapshots: snapshots,
    filter,
  });

  if (!isReviewUnlocked) {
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

export interface ServiceAuthResultMeta {
  accessToken?: string;
  refreshToken?: string;
  mfaFactorId?: string | null;
}

export async function getAuthSessionService(
  sessionInput:
    | string
    | null
    | {
        uid: string;
        email: string;
        mfa?: boolean;
        fid?: string;
        aal?: 'aal1' | 'aal2';
      },
  deps?: ServiceDeps
): Promise<AuthSessionResponse> {
  const { repo } = await resolveDeps(deps);
  const authMode = repo.mode === 'local' ? 'local' : 'supabase';
  const capabilities = await repo
    .getAuthCapabilities()
    .catch(() => ({ googleOAuthEnabled: false, mfaTotpEnabled: true }));

  if (!sessionInput) {
    return {
      authenticated: false,
      googleOAuthEnabled: capabilities.googleOAuthEnabled,
      user: null,
      appliedRegulation: null,
      authMode,
    };
  }

  const parsedSession =
    typeof sessionInput === 'string'
      ? { uid: sessionInput, email: '', mfa: false, fid: undefined, aal: 'aal1' as const }
      : sessionInput;

  if (parsedSession.mfa && parsedSession.fid) {
    return {
      authenticated: false,
      mfaRequired: true,
      mfaFactorId: parsedSession.fid,
      pendingEmail: parsedSession.email,
      googleOAuthEnabled: capabilities.googleOAuthEnabled,
      user: null,
      appliedRegulation: null,
      authMode,
    };
  }

  const user = await repo.getUserById(parsedSession.uid);
  if (!user) {
    return {
      authenticated: false,
      googleOAuthEnabled: capabilities.googleOAuthEnabled,
      user: null,
      appliedRegulation: null,
      authMode,
    };
  }

  const [appliedRegulation, mfaStatus] = await Promise.all([
    repo
      .getRegulationByTrack(user.selectedTrack)
      .then(async (r) => r ?? (await repo.getRegulationByTrack('UMUM'))),
    repo.listMfaStatus(user.id).catch(() => ({ enabled: false, factors: [] })),
  ]);

  return {
    authenticated: true,
    aal: mfaStatus.enabled ? 'aal2' : parsedSession.aal ?? 'aal1',
    mfaEnabled: mfaStatus.enabled,
    mfaFactors: mfaStatus.factors,
    googleOAuthEnabled: capabilities.googleOAuthEnabled,
    user,
    appliedRegulation,
    authMode,
  };
}

export async function registerAuthService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<{ response: AuthSuccessResponse; tokens: ServiceAuthResultMeta }> {
  const parsed = registerAuthSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstMsg =
      parsed.error.issues[0]?.message ?? 'Data pendaftaran akun tidak valid';
    throw new DomainApiError(400, 'VALIDATION_ERROR', firstMsg, parsed.error.flatten());
  }

  const { repo } = await resolveDeps(deps);
  try {
    const res = await repo.registerAuthAccount({
      fullName: parsed.data.fullName,
      username: parsed.data.username ? parsed.data.username.toLowerCase() : undefined,
      phoneNumber: parsed.data.phoneNumber || undefined,
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
      educationLevel: parsed.data.educationLevel,
      major: parsed.data.major,
    });
    const appliedRegulation =
      (await repo.getRegulationByTrack(res.user.selectedTrack)) ??
      (await repo.getRegulationByTrack('UMUM'));
    if (!appliedRegulation) {
      throw new DomainApiError(500, 'INTERNAL_ERROR', 'Regulasi jalur tidak tersedia');
    }
    return {
      response: {
        authenticated: true,
        mfaRequired: false,
        aal: res.aal,
        mfaEnabled: false,
        user: res.user,
        appliedRegulation,
        isNewUser: true,
      },
      tokens: {
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
      },
    };
  } catch (err) {
    if (err instanceof DomainApiError) throw err;
    if (err instanceof Error) {
      if (err.message === 'EMAIL_ALREADY_EXISTS') {
        throw new DomainApiError(
          409,
          'CONFLICT',
          'Email sudah terdaftar. Silakan masuk dengan akun Anda.'
        );
      }
      if (err.message.startsWith('VALIDATION_ERROR:')) {
        throw new DomainApiError(
          400,
          'VALIDATION_ERROR',
          err.message.slice('VALIDATION_ERROR:'.length) || 'Data pendaftaran tidak valid'
        );
      }
    }
    throw err;
  }
}

export async function loginAuthService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<{
  response: AuthLoginOutcome;
  userForCookie: UserProfileRecord;
  tokens: ServiceAuthResultMeta;
}> {
  const parsed = loginAuthSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstMsg =
      parsed.error.issues[0]?.message ?? 'Email dan kata sandi wajib diisi';
    throw new DomainApiError(400, 'VALIDATION_ERROR', firstMsg, parsed.error.flatten());
  }

  const { repo } = await resolveDeps(deps);
  try {
    const res = await repo.authenticateWithPassword(
      parsed.data.email.toLowerCase(),
      parsed.data.password
    );
    if (res.mfaRequired && res.mfaFactorId) {
      return {
        response: {
          authenticated: false,
          mfaRequired: true,
          mfaFactorId: res.mfaFactorId,
          pendingEmail: res.user.email,
          aal: 'aal1',
        },
        userForCookie: res.user,
        tokens: {
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
          mfaFactorId: res.mfaFactorId,
        },
      };
    }

    const appliedRegulation =
      (await repo.getRegulationByTrack(res.user.selectedTrack)) ??
      (await repo.getRegulationByTrack('UMUM'));
    if (!appliedRegulation) {
      throw new DomainApiError(500, 'INTERNAL_ERROR', 'Regulasi jalur tidak tersedia');
    }
    return {
      response: {
        authenticated: true,
        mfaRequired: false,
        aal: res.aal,
        mfaEnabled: false,
        user: res.user,
        appliedRegulation,
      },
      userForCookie: res.user,
      tokens: {
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
      },
    };
  } catch (err) {
    if (err instanceof DomainApiError) throw err;
    if (err instanceof Error && err.message === 'INVALID_CREDENTIALS') {
      throw new DomainApiError(
        401,
        'UNAUTHORIZED',
        'Email atau kata sandi tidak sesuai.'
      );
    }
    throw err;
  }
}

export async function getGoogleOAuthUrlService(
  rawInput: { redirectTo?: string; codeChallenge?: string },
  deps?: ServiceDeps
): Promise<AuthOAuthUrlResponse> {
  const redirectTo = rawInput.redirectTo?.trim() ?? '';
  const codeChallenge = rawInput.codeChallenge?.trim() ?? '';
  if (!redirectTo || !codeChallenge) {
    throw new DomainApiError(
      400,
      'VALIDATION_ERROR',
      'Parameter OAuth Google tidak lengkap'
    );
  }
  const { repo } = await resolveDeps(deps);
  try {
    return await repo.getGoogleOAuthUrl({ redirectTo, codeChallenge });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('PROVIDER_DISABLED:')) {
      return {
        enabled: false,
        message: err.message.slice('PROVIDER_DISABLED:'.length),
      };
    }
    throw err;
  }
}

export async function exchangeGoogleOAuthService(
  rawInput: {
    authCode?: string;
    codeVerifier?: string;
    accessToken?: string;
    refreshToken?: string;
  },
  deps?: ServiceDeps
): Promise<{
  response: AuthLoginOutcome;
  userForCookie: UserProfileRecord;
  tokens: ServiceAuthResultMeta;
}> {
  const { repo } = await resolveDeps(deps);
  try {
    const res = await repo.exchangeGoogleOAuth(rawInput);
    if (res.mfaRequired && res.mfaFactorId) {
      return {
        response: {
          authenticated: false,
          mfaRequired: true,
          mfaFactorId: res.mfaFactorId,
          pendingEmail: res.user.email,
          aal: 'aal1',
        },
        userForCookie: res.user,
        tokens: {
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
          mfaFactorId: res.mfaFactorId,
        },
      };
    }

    const appliedRegulation =
      (await repo.getRegulationByTrack(res.user.selectedTrack)) ??
      (await repo.getRegulationByTrack('UMUM'));
    if (!appliedRegulation) {
      throw new DomainApiError(500, 'INTERNAL_ERROR', 'Regulasi jalur tidak tersedia');
    }
    return {
      response: {
        authenticated: true,
        mfaRequired: false,
        aal: res.aal,
        mfaEnabled: false,
        user: res.user,
        appliedRegulation,
      },
      userForCookie: res.user,
      tokens: {
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
      },
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'INVALID_CREDENTIALS') {
      throw new DomainApiError(
        401,
        'UNAUTHORIZED',
        'Sesi Google OAuth tidak valid atau sudah berakhir.'
      );
    }
    throw err;
  }
}

export async function enrollMfaTotpService(
  input: {
    userId: string;
    email: string;
    friendlyName?: string;
    accessToken?: string;
    refreshToken?: string;
  },
  deps?: ServiceDeps
): Promise<{
  enroll: AuthMfaEnrollResponse;
  accessToken?: string;
  refreshToken?: string;
}> {
  const { repo } = await resolveDeps(deps);
  try {
    const res = await repo.enrollMfaTotp(input);
    const trimmedQr = (res.qrCode ?? '').trim();
    const normalizedQr = trimmedQr.startsWith('data:image/')
      ? trimmedQr
      : trimmedQr.startsWith('<svg')
        ? `data:image/svg+xml;utf8,${encodeURIComponent(trimmedQr)}`
        : res.uri
          ? await renderQrDataUrl(res.uri)
          : '';
    return {
      enroll: {
        factorId: res.factorId,
        qrCode: normalizedQr,
        secret: res.secret,
        uri: res.uri,
        friendlyName: res.friendlyName,
      },
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'INVALID_CREDENTIALS') {
      throw new DomainApiError(
        401,
        'UNAUTHORIZED',
        'Sesi autentikasi Anda perlu diperbarui sebelum menyiapkan Authenticator. Silakan keluar lalu masuk kembali.'
      );
    }
    if (err instanceof Error && err.message.startsWith('VALIDATION_ERROR:')) {
      throw new DomainApiError(
        400,
        'VALIDATION_ERROR',
        err.message.slice('VALIDATION_ERROR:'.length)
      );
    }
    throw err;
  }
}

export async function verifyMfaTotpService(
  input: {
    userId: string;
    factorId: string;
    code: string;
    accessToken?: string;
    refreshToken?: string;
  },
  deps?: ServiceDeps
): Promise<{ response: AuthSuccessResponse; tokens: ServiceAuthResultMeta }> {
  const normalizedCode = input.code.replace(/\s+/g, '');
  if (!input.factorId || !/^\d{6}$/.test(normalizedCode)) {
    throw new DomainApiError(
      400,
      'VALIDATION_ERROR',
      'Masukkan tepat 6 digit angka dari aplikasi Authenticator.'
    );
  }
  const { repo } = await resolveDeps(deps);
  try {
    const verified = await repo.verifyMfaTotp({
      ...input,
      code: normalizedCode,
    });
    const appliedRegulation =
      (await repo.getRegulationByTrack(verified.user.selectedTrack)) ??
      (await repo.getRegulationByTrack('UMUM'));
    if (!appliedRegulation) {
      throw new DomainApiError(500, 'INTERNAL_ERROR', 'Regulasi jalur tidak tersedia');
    }
    return {
      response: {
        authenticated: true,
        mfaRequired: false,
        aal: 'aal2',
        mfaEnabled: true,
        user: verified.user,
        appliedRegulation,
      },
      tokens: {
        accessToken: verified.accessToken,
        refreshToken: verified.refreshToken,
      },
    };
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'INVALID_OTP' || err.message === 'INVALID_CREDENTIALS') {
        throw new DomainApiError(
          401,
          'UNAUTHORIZED',
          'Kode OTP 6 digit tidak valid atau sudah kedaluwarsa. Periksa kembali aplikasi Authenticator Anda.'
        );
      }
      if (err.message === 'NOT_FOUND') {
        throw new DomainApiError(404, 'NOT_FOUND', 'Faktor Authenticator tidak ditemukan.');
      }
    }
    throw err;
  }
}

export async function unenrollMfaTotpService(
  input: { userId: string; factorId: string },
  deps?: ServiceDeps
): Promise<{ ok: true; enabled: false }> {
  if (!input.factorId) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'factorId wajib disertakan.');
  }
  const { repo } = await resolveDeps(deps);
  try {
    await repo.unenrollMfaTotp(input);
    return { ok: true, enabled: false };
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      throw new DomainApiError(404, 'NOT_FOUND', 'Faktor Authenticator tidak ditemukan.');
    }
    throw err;
  }
}

export async function forgotPasswordService(
  rawInput: unknown,
  redirectTo?: string,
  deps?: ServiceDeps
): Promise<{ ok: true; message: string }> {
  const parsed = forgotPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstMsg =
      parsed.error.issues[0]?.message ?? 'Masukkan alamat email yang valid';
    throw new DomainApiError(400, 'VALIDATION_ERROR', firstMsg);
  }
  const { repo } = await resolveDeps(deps);
  await repo.requestPasswordReset(parsed.data.email.toLowerCase(), redirectTo);
  return {
    ok: true,
    message:
      'Jika email terdaftar pada portal, tautan pemulihan kata sandi telah diproses.',
  };
}

export async function getProfileService(
  userId = DEMO_USER_ID,
  deps?: ServiceDeps
): Promise<{ user: UserProfileRecord; appliedRegulation: ExamRegulationRecord }> {
  const { repo } = await resolveDeps(deps);
  const user = await repo.getUserById(userId);
  if (!user) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Profil pengguna tidak ditemukan');
  }
  const appliedRegulation = await repo.getRegulationByTrack(user.selectedTrack);
  if (!appliedRegulation) {
    throw new DomainApiError(500, 'INTERNAL_ERROR', 'Regulasi jalur tidak tersedia');
  }
  return { user, appliedRegulation };
}

export async function getPackagesService(
  deps?: ServiceDeps
): Promise<{ packages: ExamPackageRecord[] }> {
  const { repo } = await resolveDeps(deps);
  const packages = await repo.getPublishedPackages();
  return { packages };
}

export async function listAttemptsService(
  userId = DEMO_USER_ID,
  deps?: ServiceDeps
): Promise<{ attempts: ExamAttemptRecord[] }> {
  const { repo } = await resolveDeps(deps);
  const attempts = await repo.listAttemptsByUser(userId);
  return { attempts };
}

export async function getPinnedFormationsService(
  userId = DEMO_USER_ID,
  deps?: ServiceDeps
): Promise<PinFormationResponse> {
  const { repo } = await resolveDeps(deps);
  const pinned = await repo.getPinnedFormations(userId);
  return {
    pinned: pinned.map((p) => ({
      slotOrder: p.pin.slotOrder,
      isPrimary: p.pin.isPrimary,
      formation: p.formation,
    })),
  };
}

const DRILLING_CATEGORY_INFO: Record<
  TestCategory,
  { title: string; subtitle: string; scoringRule: string; passingGradeMin: number | null }
> = {
  TWK: {
    title: 'Tes Wawasan Kebangsaan',
    subtitle: 'Nasionalisme, Integritas, Bela Negara, Empat Pilar & EYD V',
    scoringRule: 'Benar +5 · Salah/Kosong 0',
    passingGradeMin: 65,
  },
  TIU: {
    title: 'Tes Intelegensia Umum',
    subtitle: 'Verbal Analitis/Induktif/Silogisme, Numerik & Figural 2026',
    scoringRule: 'Benar +5 · Salah/Kosong 0',
    passingGradeMin: 80,
  },
  TKP: {
    title: 'Tes Karakteristik Pribadi',
    subtitle:
      'Pelayanan Publik, Jejaring, Sosbud, Adaptasi TIK, Profesionalisme & Anti Radikalisme',
    scoringRule: 'Bobot Berjenjang 1–5 · Kosong 0',
    passingGradeMin: 166,
  },
};

const startDrillingSchema = z.object({
  userId: z.string().min(1).optional(),
  selectedTopicSlugs: z.array(z.string().min(1)).min(1),
  questionCount: z.number().int().min(1).max(150),
  timingMode: z.enum(['TOTAL', 'PER_QUESTION']),
  durationMinutes: z.number().int().min(5).max(180),
  perQuestionSeconds: z.number().int().min(15).max(300),
  shuffle: z.boolean().optional().default(true),
  preview: z.boolean().optional().default(false),
});

const syncDrillingSchema = z.object({
  sessionId: z.string().min(1),
  questionId: z.string().min(1),
  questionNumber: z.number().int().min(1).max(200),
  option: optionEnum.nullable(),
  isDoubtful: z.boolean(),
  timeSpentSec: z.number().int().min(0).max(10800),
  currentIndex: z.number().int().min(0).max(200).optional(),
});

const updateDrillingIndexSchema = z.object({
  sessionId: z.string().min(1),
  currentIndex: z.number().int().min(0).max(200),
});

const submitDrillingSchema = z.object({
  sessionId: z.string().min(1),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        questionNumber: z.number().int().min(1).max(200),
        option: optionEnum.nullable(),
        isDoubtful: z.boolean(),
        timeSpentSec: z.number().int().min(0).max(10800),
      })
    )
    .optional(),
});

function sanitizeDrillingQuestions(
  ordered: Array<{ questionNumber: number; question: QuestionRecord }>
): SanitizedQuestion[] {
  return ordered.map(({ questionNumber, question }) => ({
    id: question.id,
    questionNumber,
    topicId: question.topicId,
    topicSlug: question.topicSlug,
    topicName: question.topicName,
    category: question.category,
    subTopicTag: question.subTopicTag,
    difficulty: question.difficulty,
    questionText: question.questionText,
    imageUrl: question.imageUrl,
    options: question.options
      .slice()
      .sort((a, b) => a.optionKey.localeCompare(b.optionKey))
      .map((o) => ({
        key: o.optionKey,
        text: o.optionText,
        imageUrl: o.imageUrl ?? null,
      })),
  }));
}

function buildDrillingTitle(
  categories: TestCategory[],
  questionCount: number
): string {
  if (categories.length === 1) {
    return `Drilling Fokus ${categories[0]} (${questionCount} Soal)`;
  }
  return `Drilling Campuran ${categories.join('+')} (${questionCount} Soal)`;
}

export async function getDrillingMetaService(
  deps?: ServiceDeps
): Promise<DrillingCurriculumMetaResponse> {
  const { repo } = await resolveDeps(deps);
  const [topics, { countsByTopicId }] = await Promise.all([
    repo.getTopics(),
    repo.getTopicQuestionCounts(),
  ]);

  const topicCounts: Record<string, number> = {};
  for (const t of topics) {
    topicCounts[t.slug] = countsByTopicId[t.id] ?? 0;
  }

  const categories: DrillingCategoryMeta[] = (['TWK', 'TIU', 'TKP'] as TestCategory[]).map(
    (cat) => {
      const catTopics = topics
        .filter((t) => t.category === cat)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const questionCount = catTopics.reduce(
        (sum, t) => sum + (topicCounts[t.slug] ?? 0),
        0
      );
      const metaInfo = DRILLING_CATEGORY_INFO[cat];
      return {
        category: cat,
        title: metaInfo.title,
        subtitle: metaInfo.subtitle,
        scoringRule: metaInfo.scoringRule,
        passingGradeMin: metaInfo.passingGradeMin,
        questionCount,
        topics: catTopics,
      };
    }
  );

  const totalQuestions = categories.reduce((sum, c) => sum + c.questionCount, 0);
  return { categories, topicCounts, totalQuestions };
}

export async function getActiveDrillingService(
  userId = DEMO_USER_ID,
  deps?: ServiceDeps
): Promise<{ session: ActiveDrillingSession | null }> {
  const { repo, now } = await resolveDeps(deps);
  const active = await repo.getActiveDrillingSessionRecord(userId);
  if (!active) return { session: null };

  if (
    active.timingMode === 'TOTAL' &&
    now().getTime() > Date.parse(active.serverEndTime) + NETWORK_GRACE_MS
  ) {
    return { session: null };
  }

  const qIds = active.questionRefs.map((r) => r.questionId);
  const qList = await repo.listQuestionsByIds(qIds);
  const qMap = new Map(qList.map((q) => [q.id, q]));
  const ordered = active.questionRefs
    .slice()
    .sort((a, b) => a.questionNumber - b.questionNumber)
    .map((r) => ({ questionNumber: r.questionNumber, question: qMap.get(r.questionId)! }))
    .filter((item) => Boolean(item.question));

  return {
    session: {
      sessionId: active.id,
      title: active.title,
      categories: active.categories,
      selectedTopicSlugs: active.selectedTopicSlugs,
      timingMode: active.timingMode,
      durationMinutes: active.durationMinutes,
      perQuestionSeconds: active.perQuestionSeconds,
      status: active.status,
      startedAt: active.startedAt,
      serverEndTime: active.serverEndTime,
      serverNow: now().toISOString(),
      currentIndex: active.currentIndex,
      questions: sanitizeDrillingQuestions(ordered),
      savedAnswers: Object.values(active.drafts).sort(
        (a, b) => a.questionNumber - b.questionNumber
      ),
    },
  };
}

export async function startDrillingService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<ActiveDrillingSession> {
  const parsed = startDrillingSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(
      400,
      'VALIDATION_ERROR',
      'Konfigurasi drilling tidak valid',
      parsed.error.flatten()
    );
  }

  const { repo, now } = await resolveDeps(deps);
  const userId = parsed.data.userId ?? DEMO_USER_ID;

  const entitlement = await repo.getUserEntitlement(userId);
  const hasUnlimitedDrilling =
    entitlement.hasAllAccess || entitlement.hasUnlimitedDrilling;
  let isPreview = false;
  let targetQuestionCount = parsed.data.questionCount;

  if (!hasUnlimitedDrilling) {
    if (parsed.data.preview) {
      isPreview = true;
      targetQuestionCount = Math.min(Math.max(parsed.data.questionCount, 3), 5);
    } else if (entitlement.drillingQuota > 0) {
      const consumed = await repo.consumeDrillingQuota(userId);
      if (!consumed.allowed) {
        throw new DomainApiError(
          403,
          'PAYMENT_REQUIRED',
          'Kuota drilling soal Anda sudah habis. Gunakan Mode Preview Gratis (5 soal) atau upgrade ke Bundling 12 / Paket Lengkap All-Access.',
          {
            lockType: 'DRILLING',
            previewAvailable: true,
            drillingQuota: consumed.entitlement.drillingQuota,
          }
        );
      }
    } else {
      throw new DomainApiError(
        403,
        'PAYMENT_REQUIRED',
        'Kuota drilling soal Anda habis (0 tersisa). Coba Mode Preview Gratis 5 soal atau upgrade paket.',
        {
          lockType: 'DRILLING',
          previewAvailable: true,
          drillingQuota: 0,
        }
      );
    }
  }

  // Batalkan sesi berjalan sebelumnya bila user memulai sesi baru
  const previousActive = await repo.getActiveDrillingSessionRecord(userId);
  if (previousActive) {
    await repo.abandonDrillingSessionRecord(previousActive.id);
  }

  const allTopics = await repo.getTopics();
  const slugSet = new Set(parsed.data.selectedTopicSlugs);
  const chosenTopics = allTopics.filter((t) => slugSet.has(t.slug));
  if (chosenTopics.length === 0) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Submateri drilling tidak ditemukan');
  }

  const [pool, recentSessionRefs] = await Promise.all([
    repo.listDrillingQuestionPool(chosenTopics.map((t) => t.id)),
    parsed.data.shuffle
      ? repo.listDrillingSessionRefs(userId, 30)
      : Promise.resolve([]),
  ]);
  const seenStats = parsed.data.shuffle
    ? buildDrillingSeenStats(recentSessionRefs)
    : undefined;
  const poolByTopicId = chosenTopics.map((t) => ({
    topicId: t.id,
    pool: pool.filter((q) => q.topicId === t.id),
  }));

  const pickedMeta = selectDrillingQuestionsStratified<DrillingPoolQuestionMeta>(
    poolByTopicId,
    targetQuestionCount,
    parsed.data.shuffle,
    seenStats
  );
  if (pickedMeta.length === 0) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Soal drilling belum tersedia untuk topik terpilih');
  }

  const fetchedQuestions = await repo.listQuestionsByIds(pickedMeta.map((p) => p.id));
  const qById = new Map(fetchedQuestions.map((q) => [q.id, q]));
  const ordered = pickedMeta
    .map((m, idx) => ({
      questionNumber: idx + 1,
      question: qById.get(m.id)!,
    }))
    .filter((item) => Boolean(item.question));

  const categories = Array.from(new Set(chosenTopics.map((t) => t.category)));
  const currentNow = now();
  const startedAt = currentNow.toISOString();
  const totalSec =
    parsed.data.timingMode === 'PER_QUESTION'
      ? ordered.length * parsed.data.perQuestionSeconds
      : parsed.data.durationMinutes * 60;
  const serverEndTime = new Date(currentNow.getTime() + totalSec * 1000).toISOString();

  const stored = await repo.createDrillingSessionRecord({
    id: `drill-${randomUUID()}`,
    userId,
    title: isPreview
      ? `Preview Drilling (${ordered.length} Soal)`
      : buildDrillingTitle(categories, ordered.length),
    categories,
    selectedTopicSlugs: chosenTopics.map((t) => t.slug),
    timingMode: parsed.data.timingMode,
    durationMinutes: parsed.data.durationMinutes,
    perQuestionSeconds: parsed.data.perQuestionSeconds,
    questionRefs: ordered.map((o) => ({
      questionNumber: o.questionNumber,
      questionId: o.question.id,
    })),
    startedAt,
    serverEndTime,
  });

  return {
    sessionId: stored.id,
    title: stored.title,
    categories: stored.categories,
    selectedTopicSlugs: stored.selectedTopicSlugs,
    timingMode: stored.timingMode,
    durationMinutes: stored.durationMinutes,
    perQuestionSeconds: stored.perQuestionSeconds,
    status: stored.status,
    isPreview,
    startedAt: stored.startedAt,
    serverEndTime: stored.serverEndTime,
    serverNow: startedAt,
    currentIndex: 0,
    questions: sanitizeDrillingQuestions(ordered),
    savedAnswers: [],
  };
}

export async function syncDrillingService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<{ ok: true; syncedAt: string }> {
  const parsed = syncDrillingSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Payload sync drilling tidak valid');
  }

  const { repo, now } = await resolveDeps(deps);
  if (deps?.actorUserId) {
    const existingSession = await repo.getDrillingSessionRecordById(
      parsed.data.sessionId
    );
    if (!existingSession) {
      throw new DomainApiError(404, 'NOT_FOUND', 'Sesi drilling tidak ditemukan');
    }
    assertOwnership(existingSession.userId, deps.actorUserId);
  }
  const syncedAt = now().toISOString();
  const draft: DraftAnswer = {
    questionId: parsed.data.questionId,
    questionNumber: parsed.data.questionNumber,
    option: parsed.data.option,
    isDoubtful: parsed.data.isDoubtful,
    timeSpentSec: parsed.data.timeSpentSec,
    updatedAt: syncedAt,
  };
  await repo.syncDrillingDraftRecord(
    parsed.data.sessionId,
    draft,
    parsed.data.currentIndex
  );
  return { ok: true, syncedAt };
}

export async function updateDrillingIndexService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<{ ok: true }> {
  const parsed = updateDrillingIndexSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Index soal tidak valid');
  }
  const { repo } = await resolveDeps(deps);
  if (deps?.actorUserId) {
    const existingSession = await repo.getDrillingSessionRecordById(
      parsed.data.sessionId
    );
    if (!existingSession) {
      throw new DomainApiError(404, 'NOT_FOUND', 'Sesi drilling tidak ditemukan');
    }
    assertOwnership(existingSession.userId, deps.actorUserId);
  }
  await repo.updateDrillingIndexRecord(
    parsed.data.sessionId,
    parsed.data.currentIndex
  );
  return { ok: true };
}

export async function abandonDrillingService(
  sessionId: string,
  deps?: ServiceDeps
): Promise<{ ok: true }> {
  if (!sessionId) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'sessionId wajib diisi');
  }
  const { repo } = await resolveDeps(deps);
  if (deps?.actorUserId) {
    const existingSession = await repo.getDrillingSessionRecordById(sessionId);
    if (!existingSession) {
      throw new DomainApiError(404, 'NOT_FOUND', 'Sesi drilling tidak ditemukan');
    }
    assertOwnership(existingSession.userId, deps.actorUserId);
  }
  await repo.abandonDrillingSessionRecord(sessionId);
  return { ok: true };
}

function buildDrillingResultFromStored(
  stored: StoredDrillingSession,
  questions: QuestionRecord[],
  drafts: Record<string, DraftAnswer>,
  submittedAt: string
): { result: DrillingResult; gradedSummary: DrillingGradedSummary } {
  const qById = new Map(questions.map((q) => [q.id, q]));
  const ordered = stored.questionRefs
    .slice()
    .sort((a, b) => a.questionNumber - b.questionNumber)
    .map((ref) => ({
      questionNumber: ref.questionNumber,
      question: qById.get(ref.questionId)!,
    }))
    .filter((item) => Boolean(item.question));

  const grading = gradeExamAnswers(ordered, Object.values(drafts));
  const { topicBreakdown: rawTopics, allReviewItems } = buildAnswerReviewAndTopics(
    grading.gradedAnswers,
    qById
  );

  const totalQuestions = ordered.length;
  const maxScore = totalQuestions * 5;
  const obtainedScore = grading.totalScore;
  const accuracyPercent =
    maxScore > 0 ? Number(((obtainedScore / maxScore) * 100).toFixed(1)) : 0;
  const maxPointCount = grading.gradedAnswers.filter(
    (a) => a.awardedScore === 5
  ).length;
  const avgSecPerQuestion =
    totalQuestions > 0
      ? Number((grading.totalTimeSpentSec / totalQuestions).toFixed(1))
      : 0;

  const catAgg = new Map<
    TestCategory,
    { questionCount: number; answeredCount: number; obtainedScore: number }
  >();
  for (const ans of allReviewItems) {
    const prev = catAgg.get(ans.category) ?? {
      questionCount: 0,
      answeredCount: 0,
      obtainedScore: 0,
    };
    prev.questionCount += 1;
    if (ans.selectedOption !== null) prev.answeredCount += 1;
    prev.obtainedScore += ans.awardedScore;
    catAgg.set(ans.category, prev);
  }

  const categorySummaries: DrillingCategorySummary[] = stored.categories.map((cat) => {
    const c = catAgg.get(cat) ?? {
      questionCount: 0,
      answeredCount: 0,
      obtainedScore: 0,
    };
    const cMax = c.questionCount * 5;
    return {
      category: cat,
      questionCount: c.questionCount,
      answeredCount: c.answeredCount,
      obtainedScore: c.obtainedScore,
      maxScore: cMax,
      accuracyPercent:
        cMax > 0 ? Number(((c.obtainedScore / cMax) * 100).toFixed(1)) : 0,
    };
  });

  const topicBreakdown = rawTopics;

  const gradedSummary: DrillingGradedSummary = {
    submittedAt,
    totalQuestions,
    answeredCount: grading.answeredCount,
    maxPointCount,
    obtainedScore,
    maxScore,
    accuracyPercent,
    totalTimeSpentSec: grading.totalTimeSpentSec,
    avgSecPerQuestion,
    idealSecPerQuestion: IDEAL_SEC_PER_QUESTION,
    categorySummaries,
    topicBreakdown,
  };

  const result: DrillingResult = {
    sessionId: stored.id,
    title: stored.title,
    categories: stored.categories,
    selectedTopicSlugs: stored.selectedTopicSlugs,
    timingMode: stored.timingMode,
    durationMinutes: stored.durationMinutes,
    perQuestionSeconds: stored.perQuestionSeconds,
    status: 'SUBMITTED',
    startedAt: stored.startedAt,
    submittedAt,
    totalQuestions,
    answeredCount: grading.answeredCount,
    maxPointCount,
    obtainedScore,
    maxScore,
    accuracyPercent,
    totalTimeSpentSec: grading.totalTimeSpentSec,
    avgSecPerQuestion,
    idealSecPerQuestion: IDEAL_SEC_PER_QUESTION,
    categorySummaries,
    topicBreakdown,
    answers: allReviewItems,
  };

  return { result, gradedSummary };
}

export async function submitDrillingService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<DrillingResult> {
  const parsed = submitDrillingSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'Payload submit drilling tidak valid');
  }

  const { repo, now } = await resolveDeps(deps);
  const stored = await repo.getDrillingSessionRecordById(parsed.data.sessionId);
  if (!stored) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Sesi drilling tidak ditemukan');
  }
  assertOwnership(stored.userId, deps?.actorUserId);

  const questions = await repo.listQuestionsByIds(
    stored.questionRefs.map((r) => r.questionId)
  );

  // Bila sudah disubmit sebelumnya (mis. double click), kembalikan hasil tersimpan secara idempoten
  if (stored.status === 'SUBMITTED') {
    return buildDrillingResultFromStored(
      stored,
      questions,
      stored.drafts,
      stored.submittedAt ?? now().toISOString()
    ).result;
  }

  const submittedAt = now().toISOString();
  const mergedDrafts: Record<string, DraftAnswer> = { ...stored.drafts };
  for (const fb of parsed.data.answers ?? []) {
    mergedDrafts[fb.questionId] = {
      questionId: fb.questionId,
      questionNumber: fb.questionNumber,
      option: fb.option,
      isDoubtful: fb.isDoubtful,
      timeSpentSec: fb.timeSpentSec,
      updatedAt: submittedAt,
    };
  }

  const { result, gradedSummary } = buildDrillingResultFromStored(
    stored,
    questions,
    mergedDrafts,
    submittedAt
  );

  await repo.completeDrillingSessionRecord({
    sessionId: stored.id,
    submittedAt,
    draftsJson: mergedDrafts,
    gradedSummary,
  });

  return result;
}

export async function listDrillingHistoryService(
  userId = DEMO_USER_ID,
  deps?: ServiceDeps
): Promise<{ items: DrillingHistoryItem[] }> {
  const { repo } = await resolveDeps(deps);
  const items = await repo.listDrillingHistoryRecords(userId);
  return { items };
}

export async function getDrillingResultService(
  sessionId: string,
  deps?: ServiceDeps
): Promise<DrillingResult> {
  if (!sessionId) {
    throw new DomainApiError(400, 'VALIDATION_ERROR', 'sessionId wajib diisi');
  }
  const { repo } = await resolveDeps(deps);
  const stored = await repo.getDrillingSessionRecordById(sessionId);
  if (!stored || stored.status !== 'SUBMITTED') {
    throw new DomainApiError(404, 'NOT_FOUND', 'Hasil sesi drilling tidak ditemukan');
  }
  assertOwnership(stored.userId, deps?.actorUserId);

  const questions = await repo.listQuestionsByIds(
    stored.questionRefs.map((r) => r.questionId)
  );
  return buildDrillingResultFromStored(
    stored,
    questions,
    stored.drafts,
    stored.submittedAt ?? stored.startedAt
  ).result;
}

// ============================================================================
// EPIC 6: SISTEM KUOTA PAKET, ALL-ACCESS & WEBHOOK PEMBAYARAN
// ============================================================================

const packageBillingCodeEnum = z.enum([
  'SATUAN_1',
  'BUNDLING_3',
  'BUNDLING_6',
  'BUNDLING_12',
  'ALL_ACCESS',
]);

const createTransactionSchema = z.object({
  packageCode: packageBillingCodeEnum,
  paymentMethod: z
    .enum(['qris_static_sim', 'manual_qris_wa'])
    .optional()
    .default('qris_static_sim'),
  targetPackageId: z.string().min(1).optional(),
  userId: z.string().min(1).optional(),
});

const paymentWebhookSchema = z.object({
  orderId: z.string().min(1),
  status: z.enum(['paid', 'failed', 'expired']),
  signature: z.string().min(1).optional(),
  paymentMethod: z.string().optional(),
  externalReference: z.string().optional(),
});

const unlockPackageSchema = z.object({
  packageId: z.string().min(1),
  userId: z.string().min(1).optional(),
});

function getPaymentWebhookSecret(): string {
  return (
    process.env.PAYMENT_WEBHOOK_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    'sahabat-cpns-qris-webhook-2026-dev-secret'
  );
}

export function signPaymentWebhook(orderId: string, status: string): string {
  return createHmac('sha256', getPaymentWebhookSecret())
    .update(`${orderId}:${status}`)
    .digest('hex');
}

function verifyPaymentWebhookSignature(
  orderId: string,
  status: string,
  signature: string
): boolean {
  const expected = signPaymentWebhook(orderId, status);
  const providedBuf = Buffer.from(signature.trim().toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(providedBuf, expectedBuf);
}

export async function getEntitlementsService(
  userId = DEMO_USER_ID,
  deps?: ServiceDeps
): Promise<EntitlementsResponse> {
  const { repo } = await resolveDeps(deps);
  const [entitlement, transactions] = await Promise.all([
    repo.getUserEntitlement(userId),
    repo.listUserTransactions(userId, 20),
  ]);
  return {
    entitlement,
    catalog: [...BILLING_CATALOG],
    transactions,
  };
}

export async function unlockTryoutPackageService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<UnlockPackageResponse> {
  const parsed = unlockPackageSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(
      400,
      'VALIDATION_ERROR',
      'Parameter buka paket tidak valid',
      parsed.error.flatten()
    );
  }

  const { repo } = await resolveDeps(deps);
  const userId = parsed.data.userId ?? DEMO_USER_ID;
  const pkgBundle = await repo.getPackageWithQuestions(parsed.data.packageId);
  if (!pkgBundle) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Paket tryout tidak ditemukan');
  }

  const pkg = pkgBundle.examPackage;
  if (pkg.isFree || pkg.code === 'SKD-2026-PART-01') {
    const entitlement = await repo.getUserEntitlement(userId);
    return {
      unlocked: true,
      consumedQuota: false,
      packageId: pkg.id,
      entitlement,
    };
  }

  const claimed = await repo.claimTryoutPackageQuota(userId, pkg.id);
  if (!claimed.unlocked) {
    throw new DomainApiError(
      403,
      'PAYMENT_REQUIRED',
      'Kuota paket Try Out Anda habis. Beli Paket Satuan, Bundling, atau All-Access terlebih dahulu.',
      {
        lockType: 'TRYOUT_PACKAGE',
        packageId: pkg.id,
        tryoutQuota: claimed.entitlement.tryoutQuota,
        canUseQuota: false,
      }
    );
  }

  return {
    unlocked: true,
    consumedQuota: claimed.consumedQuota,
    packageId: pkg.id,
    entitlement: claimed.entitlement,
  };
}

export async function createTransactionService(
  rawInput: unknown,
  deps?: ServiceDeps
): Promise<CreateTransactionResponse> {
  const parsed = createTransactionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(
      400,
      'VALIDATION_ERROR',
      'Parameter transaksi pembayaran tidak valid',
      parsed.error.flatten()
    );
  }

  const { repo } = await resolveDeps(deps);
  const userId = parsed.data.userId ?? DEMO_USER_ID;
  const user = await repo.getUserById(userId);
  if (!user) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Akun pengguna tidak ditemukan');
  }

  const spec = BILLING_BY_CODE.get(parsed.data.packageCode as PackageBillingCode);
  if (!spec) {
    throw new DomainApiError(404, 'NOT_FOUND', 'Kode paket pembayaran tidak dikenal');
  }

  const orderId = `CPNS-${Date.now().toString(36).toUpperCase()}-${randomUUID()
    .slice(0, 6)
    .toUpperCase()}`;
  const qrisPayload = buildQrisPayloadString({
    orderId,
    amount: spec.amount,
  });
  const qrCodeDataUrl = await renderQrDataUrl(qrisPayload);

  const allowSimulation =
    process.env.ALLOW_PAYMENT_SIMULATION === 'true' ||
    process.env.NODE_ENV !== 'production';

  const transaction = await repo.createTransactionRecord({
    id: randomUUID(),
    orderId,
    userId,
    packageCode: spec.code,
    quotaGranted: spec.quotaGranted,
    drillingQuotaGranted: spec.drillingQuotaGranted,
    grantUnlimitedDrilling: spec.grantUnlimitedDrilling,
    grantAllAccess: spec.grantAllAccess,
    amount: spec.amount,
    paymentMethod: parsed.data.paymentMethod,
    paymentPayload: {
      packageName: spec.name,
      shortLabel: spec.shortLabel,
      targetPackageId: parsed.data.targetPackageId ?? null,
      merchantNmid: GOPAY_MERCHANT_QRIS_META.nmid,
      qrisPayload,
    },
  });

  return {
    transaction,
    qrisPayload,
    staticQrisPayload: GOPAY_MERCHANT_STATIC_QRIS,
    merchantName: GOPAY_MERCHANT_QRIS_META.merchantName,
    merchantNmid: GOPAY_MERCHANT_QRIS_META.nmid,
    qrCodeDataUrl,
    ...(allowSimulation ? { confirmSignature: signPaymentWebhook(orderId, 'paid') } : {}),
    simulatedGateway: allowSimulation,
    message:
      parsed.data.paymentMethod === 'manual_qris_wa'
        ? `Invoice ${orderId} dibuat. Pindai QRIS GoPay Merchant SAHABAT CPNS lalu kirim bukti pembayaran ke WhatsApp admin.`
        : `Invoice QRIS GoPay Merchant ${orderId} siap dibayar (${spec.priceDisplay}).`,
  };
}

export async function processPaymentWebhookService(
  rawInput: unknown,
  headerSignature?: string,
  deps?: ServiceDeps
): Promise<PaymentWebhookResponse> {
  const parsed = paymentWebhookSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainApiError(
      400,
      'VALIDATION_ERROR',
      'Payload webhook pembayaran tidak valid',
      parsed.error.flatten()
    );
  }

  const signature = headerSignature?.trim() || parsed.data.signature?.trim() || '';
  if (
    !signature ||
    !verifyPaymentWebhookSignature(parsed.data.orderId, parsed.data.status, signature)
  ) {
    throw new DomainApiError(
      401,
      'UNAUTHORIZED',
      'Tanda tangan webhook pembayaran tidak valid'
    );
  }

  const { repo, now } = await resolveDeps(deps);
  if (parsed.data.status === 'paid') {
    try {
      const res = await repo.markTransactionPaidAndGrant(parsed.data.orderId, {
        webhookConfirmedAt: now().toISOString(),
        ...(parsed.data.paymentMethod ? { paymentMethod: parsed.data.paymentMethod } : {}),
        ...(parsed.data.externalReference
          ? { externalReference: parsed.data.externalReference }
          : {}),
      });
      return res;
    } catch (err) {
      if (err instanceof Error && err.message === 'TRANSACTION_NOT_FOUND') {
        throw new DomainApiError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan');
      }
      throw err;
    }
  }

  try {
    const res = await repo.updateTransactionStatus({
      orderId: parsed.data.orderId,
      status: parsed.data.status,
      paymentPayload: {
        webhookUpdatedAt: now().toISOString(),
        ...(parsed.data.externalReference
          ? { externalReference: parsed.data.externalReference }
          : {}),
      },
    });
    return { ...res, newlyPaid: false };
  } catch (err) {
    if (err instanceof Error && err.message === 'TRANSACTION_NOT_FOUND') {
      throw new DomainApiError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan');
    }
    throw err;
  }
}
