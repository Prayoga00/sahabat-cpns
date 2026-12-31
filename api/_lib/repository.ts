import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { AuthMfaFactorInfo, FormationsQueryParams } from '../../src/types/api.js';
import {
  buildFullAccessEntitlement,
  isFullAccessEmail,
} from './billing-catalog.js';
import type { DrillingSessionRefRecord } from './drilling-selector.js';
import {
  buildTotpUri,
  generateBase32Secret,
  renderQrDataUrl,
  verifyTotpCode,
} from './totp.js';
import type {
  ApplicantTrack,
  DraftAnswer,
  EducationLevel,
  ExamAttemptRecord,
  ExamPackageRecord,
  ExamRegulationRecord,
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
  UserEntitlementRecord,
  UserProfileRecord,
} from '../../src/types/domain.js';
import type {
  DrillingGradedSummary,
  DrillingHistoryItem,
  DrillingSessionQuestionRef,
  DrillingTimingMode,
  StoredDrillingSession,
} from '../../src/types/drilling.js';
import {
  ALL_SEED_QUESTIONS,
  SEED_FORMATIONS,
  SEED_MATERIALS,
  SEED_PACKAGES,
  SEED_PINNED_FORMATIONS,
  SEED_RANKING_SNAPSHOTS,
  SEED_REGULATIONS,
  SEED_TOPICS,
  SEED_USERS,
  type SeedRankingSnapshot,
} from '../../src/data/seed-data.js';

export interface DrillingPoolQuestionMeta {
  id: string;
  topicId: string;
  category: TestCategory;
  subTopicTag: string;
  difficulty: number;
}

export interface AuthRepoLoginResult {
  user: UserProfileRecord;
  accessToken?: string;
  refreshToken?: string;
  mfaRequired: boolean;
  mfaFactorId: string | null;
  aal: 'aal1' | 'aal2';
}

export interface AuthRepoCapabilities {
  googleOAuthEnabled: boolean;
  mfaTotpEnabled: boolean;
}

export interface MfaRepoStatus {
  enabled: boolean;
  factors: AuthMfaFactorInfo[];
}

export interface MfaRepoEnrollResult {
  factorId: string;
  friendlyName: string;
  qrCode: string;
  secret: string;
  uri: string;
  accessToken?: string;
  refreshToken?: string;
}

export interface MfaRepoVerifyResult {
  verified: true;
  user: UserProfileRecord;
  accessToken?: string;
  refreshToken?: string;
  aal: 'aal2';
}

export interface AppRepository {
  readonly mode: 'postgres' | 'supabase' | 'local';
  getRegulations(fiscalYear?: number): Promise<ExamRegulationRecord[]>;
  getRegulationByTrack(
    track: ApplicantTrack,
    fiscalYear?: number
  ): Promise<ExamRegulationRecord | null>;
  getUserById(userId: string): Promise<UserProfileRecord | null>;
  registerAuthAccount(input: {
    fullName: string;
    username?: string;
    phoneNumber?: string;
    email: string;
    password: string;
    educationLevel?: EducationLevel;
    major?: string;
  }): Promise<AuthRepoLoginResult>;
  authenticateWithPassword(
    email: string,
    password: string
  ): Promise<AuthRepoLoginResult>;
  requestPasswordReset(email: string, redirectTo?: string): Promise<void>;
  getAuthCapabilities(): Promise<AuthRepoCapabilities>;
  getGoogleOAuthUrl(input: {
    redirectTo: string;
    codeChallenge: string;
  }): Promise<{ enabled: boolean; url?: string }>;
  exchangeGoogleOAuth(input: {
    authCode?: string;
    codeVerifier?: string;
    accessToken?: string;
    refreshToken?: string;
  }): Promise<AuthRepoLoginResult>;
  listMfaStatus(userId: string): Promise<MfaRepoStatus>;
  enrollMfaTotp(input: {
    userId: string;
    email: string;
    friendlyName?: string;
    accessToken?: string;
    refreshToken?: string;
  }): Promise<MfaRepoEnrollResult>;
  verifyMfaTotp(input: {
    userId: string;
    factorId: string;
    code: string;
    accessToken?: string;
    refreshToken?: string;
  }): Promise<MfaRepoVerifyResult>;
  unenrollMfaTotp(input: { userId: string; factorId: string }): Promise<void>;
  updateUserProfile(
    userId: string,
    patch: {
      selectedTrack: ApplicantTrack;
      educationLevel?: EducationLevel;
      major?: string;
    }
  ): Promise<UserProfileRecord | null>;
  getTopics(category?: TestCategory): Promise<LearningTopicRecord[]>;
  getMaterials(params?: {
    category?: TestCategory;
    topicSlug?: string;
  }): Promise<LearningMaterialRecord[]>;
  getPublishedPackages(): Promise<ExamPackageRecord[]>;
  getPackageWithQuestions(packageId: string): Promise<{
    examPackage: ExamPackageRecord;
    questions: Array<{ questionNumber: number; question: QuestionRecord }>;
  } | null>;
  listQuestionsByIds(ids: string[]): Promise<QuestionRecord[]>;
  findActiveAttempt(userId: string, packageId: string): Promise<ExamAttemptRecord | null>;
  listAttemptsByUser(userId: string): Promise<ExamAttemptRecord[]>;
  createAttempt(input: {
    userId: string;
    packageId: string;
    regulationId: string;
    appliedTrack: ApplicantTrack;
    durationMinutes: number;
    startedAt: string;
    serverEndTime: string;
  }): Promise<ExamAttemptRecord>;
  getAttemptById(attemptId: string): Promise<ExamAttemptRecord | null>;
  getDraftAnswers(attemptId: string): Promise<DraftAnswer[]>;
  upsertDraftAnswer(attemptId: string, draft: DraftAnswer): Promise<void>;
  completeAttempt(input: {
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
  }): Promise<ExamAttemptRecord>;
  getAttemptAnswers(attemptId: string): Promise<GradedAnswerRecord[]>;
  searchFormations(query: FormationsQueryParams): Promise<{
    items: FormationRecord[];
    totalItems: number;
  }>;
  getFormationById(formationId: string): Promise<FormationRecord | null>;
  getPinnedFormations(
    userId: string
  ): Promise<Array<{ pin: PinnedFormationRecord; formation: FormationRecord }>>;
  pinFormation(
    userId: string,
    formationId: string,
    isPrimary: boolean
  ): Promise<Array<{ pin: PinnedFormationRecord; formation: FormationRecord }>>;
  unpinFormation(
    userId: string,
    formationId: string
  ): Promise<Array<{ pin: PinnedFormationRecord; formation: FormationRecord }>>;
  getRankingSnapshots(
    packageId: string,
    formationIds: string[]
  ): Promise<SeedRankingSnapshot[]>;
  getTopicQuestionCounts(): Promise<{ countsByTopicId: Record<string, number> }>;
  listDrillingQuestionPool(topicIds: string[]): Promise<DrillingPoolQuestionMeta[]>;
  createDrillingSessionRecord(input: {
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
  }): Promise<StoredDrillingSession>;
  getActiveDrillingSessionRecord(userId: string): Promise<StoredDrillingSession | null>;
  getDrillingSessionRecordById(sessionId: string): Promise<StoredDrillingSession | null>;
  syncDrillingDraftRecord(
    sessionId: string,
    draft: DraftAnswer,
    currentIndex?: number
  ): Promise<void>;
  updateDrillingIndexRecord(sessionId: string, currentIndex: number): Promise<void>;
  abandonDrillingSessionRecord(sessionId: string): Promise<void>;
  completeDrillingSessionRecord(input: {
    sessionId: string;
    submittedAt: string;
    draftsJson: Record<string, DraftAnswer>;
    gradedSummary: DrillingGradedSummary;
  }): Promise<StoredDrillingSession>;
  listDrillingHistoryRecords(userId: string): Promise<DrillingHistoryItem[]>;
  listDrillingSessionRefs(
    userId: string,
    limit?: number
  ): Promise<DrillingSessionRefRecord[]>;
  getUserEntitlement(userId: string): Promise<UserEntitlementRecord>;
  claimTryoutPackageQuota(
    userId: string,
    packageId: string
  ): Promise<{
    unlocked: boolean;
    consumedQuota: boolean;
    entitlement: UserEntitlementRecord;
  }>;
  consumeDrillingQuota(userId: string): Promise<{
    allowed: boolean;
    consumedQuota: boolean;
    entitlement: UserEntitlementRecord;
  }>;
  createTransactionRecord(input: {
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
  }): Promise<TransactionRecord>;
  listUserTransactions(userId: string, limit?: number): Promise<TransactionRecord[]>;
  getTransactionByOrderId(orderId: string): Promise<TransactionRecord | null>;
  markTransactionPaidAndGrant(
    orderId: string,
    paymentPayload?: Record<string, unknown>
  ): Promise<{
    transaction: TransactionRecord;
    entitlement: UserEntitlementRecord;
    newlyPaid: boolean;
  }>;
  updateTransactionStatus(input: {
    orderId: string;
    status: 'failed' | 'expired';
    paymentPayload?: Record<string, unknown>;
  }): Promise<{
    transaction: TransactionRecord;
    entitlement: UserEntitlementRecord;
  }>;
}

export function buildUpdatedPinnedList(
  currentPins: PinnedFormationRecord[],
  userId: string,
  formationId: string,
  isPrimary: boolean,
  newId: () => string
): PinnedFormationRecord[] {
  const existing = currentPins.find((p) => p.formationId === formationId);
  let nextPins: PinnedFormationRecord[];

  if (existing) {
    nextPins = currentPins.map((p) => {
      if (p.formationId === formationId) {
        return { ...p, isPrimary };
      }
      return isPrimary ? { ...p, isPrimary: false } : p;
    });
  } else {
    if (currentPins.length >= 3) {
      throw new Error('PIN_LIMIT_REACHED');
    }
    const effectivePrimary = currentPins.length === 0 ? true : isPrimary;
    const cleared = effectivePrimary
      ? currentPins.map((p) => ({ ...p, isPrimary: false }))
      : currentPins.slice();
    nextPins = [
      ...cleared,
      {
        id: newId(),
        userId,
        formationId,
        isPrimary: effectivePrimary,
        slotOrder: (cleared.length + 1) as 1 | 2 | 3,
        createdAt: new Date().toISOString(),
      },
    ];
  }

  return nextPins
    .slice()
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.slotOrder - b.slotOrder)
    .map((p, idx) => ({
      ...p,
      isPrimary: idx === 0,
      slotOrder: (idx + 1) as 1 | 2 | 3,
    }));
}

export function applyFormationFilterAndSort(
  source: FormationRecord[],
  query: FormationsQueryParams
): FormationRecord[] {
  const majorNeedle = query.major?.trim().toLowerCase();
  const institutionNeedle = query.institution?.trim().toLowerCase();
  const provinceNeedle = query.province?.trim().toLowerCase();

  const filtered = source.filter((f) => {
    if (!f.isActive) return false;
    if (query.edu && f.educationLevel !== query.edu) return false;
    if (query.institutionType && f.institutionType !== query.institutionType) return false;
    if (query.type && f.needType !== query.type) return false;
    if (query.salaryMin !== undefined && f.salaryMax < query.salaryMin) return false;
    if (query.salaryMax !== undefined && f.salaryMin > query.salaryMax) return false;
    if (provinceNeedle && !f.province.toLowerCase().includes(provinceNeedle)) {
      return false;
    }
    if (
      institutionNeedle &&
      !f.institutionName.toLowerCase().includes(institutionNeedle) &&
      !f.institutionCode.toLowerCase().includes(institutionNeedle)
    ) {
      return false;
    }
    if (
      majorNeedle &&
      !f.majors.some((m) => m.toLowerCase().includes(majorNeedle))
    ) {
      return false;
    }
    return true;
  });

  const sorted = filtered.slice();
  switch (query.sortBy) {
    case 'tightening_asc':
      sorted.sort((a, b) => a.tighteningRatio - b.tighteningRatio);
      break;
    case 'quota_desc':
      sorted.sort((a, b) => b.quota - a.quota);
      break;
    case 'salary_desc':
      sorted.sort((a, b) => b.salaryMax - a.salaryMax);
      break;
    case 'tightening_desc':
    default:
      sorted.sort((a, b) => b.tighteningRatio - a.tighteningRatio);
      break;
  }

  return sorted;
}

export class LocalSeedRepository implements AppRepository {
  public readonly mode = 'local' as const;
  private readonly users = new Map<string, UserProfileRecord>();
  private readonly emailToUserId = new Map<string, string>();
  private readonly passwordHashesByUserId = new Map<string, string>();
  private readonly mfaFactorsByUser = new Map<
    string,
    Array<{
      id: string;
      friendlyName: string;
      secret: string;
      status: 'verified' | 'unverified';
      createdAt: string;
    }>
  >();
  private readonly regulations = [...SEED_REGULATIONS];
  private readonly topics = [...SEED_TOPICS];
  private readonly materials = [...SEED_MATERIALS];
  private readonly questionsById = new Map<string, QuestionRecord>();
  private readonly packagesById = new Map<string, ExamPackageRecord>();
  private readonly attempts = new Map<string, ExamAttemptRecord>();
  private readonly attemptAnswers = new Map<string, GradedAnswerRecord[]>();
  private readonly draftAnswers = new Map<string, Map<string, DraftAnswer>>();
  private readonly drillingSessions = new Map<string, StoredDrillingSession>();
  private readonly formations = new Map<string, FormationRecord>();
  private readonly pinnedByUser = new Map<string, PinnedFormationRecord[]>();
  private readonly entitlementsByUser = new Map<string, UserEntitlementRecord>();
  private readonly transactionsById = new Map<string, TransactionRecord>();
  private readonly orderIdToTxId = new Map<string, string>();

  private hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const derived = scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPasswordHash(password: string, stored: string): boolean {
    const [salt, expectedHex] = stored.split(':');
    if (!salt || !expectedHex) return false;
    const actualBuf = scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(actualBuf, expectedBuf);
  }

  constructor() {
    for (const u of SEED_USERS) {
      const copy = { ...u };
      this.users.set(copy.id, copy);
      this.emailToUserId.set(copy.email.toLowerCase(), copy.id);
      this.passwordHashesByUserId.set(copy.id, this.hashPassword('SahabatCPNS2026!'));
      this.entitlementsByUser.set(copy.id, {
        userId: copy.id,
        hasAllAccess: false,
        tryoutQuota: 0,
        drillingQuota: 12,
        hasUnlimitedDrilling: false,
        unlockedPackageIds: [],
        updatedAt: new Date().toISOString(),
      });
    }
    for (const q of ALL_SEED_QUESTIONS) this.questionsById.set(q.id, q);
    for (const p of SEED_PACKAGES) this.packagesById.set(p.id, p);
    for (const f of SEED_FORMATIONS) this.formations.set(f.id, f);
    for (const pin of SEED_PINNED_FORMATIONS) {
      const list = this.pinnedByUser.get(pin.userId) ?? [];
      list.push({ ...pin });
      this.pinnedByUser.set(pin.userId, list);
    }
  }

  async getRegulations(fiscalYear = 2026): Promise<ExamRegulationRecord[]> {
    return this.regulations.filter(
      (r) => r.fiscalYear === fiscalYear && r.isActive
    );
  }

  async getRegulationByTrack(
    track: ApplicantTrack,
    fiscalYear = 2026
  ): Promise<ExamRegulationRecord | null> {
    return (
      this.regulations.find(
        (r) => r.fiscalYear === fiscalYear && r.track === track && r.isActive
      ) ?? null
    );
  }

  async getUserById(userId: string): Promise<UserProfileRecord | null> {
    return this.users.get(userId) ?? null;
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
    const normalizedEmail = input.email.trim().toLowerCase();
    if (this.emailToUserId.has(normalizedEmail)) {
      throw new Error('EMAIL_ALREADY_EXISTS');
    }

    const id = randomUUID();
    const created: UserProfileRecord = {
      id,
      email: normalizedEmail,
      fullName: input.fullName.trim(),
      username: input.username?.trim().toLowerCase() || null,
      phoneNumber: input.phoneNumber?.trim() || null,
      selectedTrack: 'UMUM',
      educationLevel: input.educationLevel ?? null,
      major: input.major?.trim() || null,
      onboardingCompleted: false,
    };
    this.users.set(id, created);
    this.emailToUserId.set(normalizedEmail, id);
    this.passwordHashesByUserId.set(id, this.hashPassword(input.password));
    return {
      user: created,
      mfaRequired: false,
      mfaFactorId: null,
      aal: 'aal1',
    };
  }

  async authenticateWithPassword(
    email: string,
    password: string
  ): Promise<AuthRepoLoginResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const userId = this.emailToUserId.get(normalizedEmail);
    if (!userId) {
      throw new Error('INVALID_CREDENTIALS');
    }
    const storedHash = this.passwordHashesByUserId.get(userId);
    if (!storedHash || !this.verifyPasswordHash(password, storedHash)) {
      throw new Error('INVALID_CREDENTIALS');
    }
    const user = this.users.get(userId);
    if (!user) {
      throw new Error('INVALID_CREDENTIALS');
    }
    const verifiedFactor = (this.mfaFactorsByUser.get(userId) ?? []).find(
      (f) => f.status === 'verified'
    );
    return {
      user,
      mfaRequired: Boolean(verifiedFactor),
      mfaFactorId: verifiedFactor?.id ?? null,
      aal: 'aal1',
    };
  }

  async requestPasswordReset(_email: string, _redirectTo?: string): Promise<void> {
    // No-op in offline/local repository
  }

  async getAuthCapabilities(): Promise<AuthRepoCapabilities> {
    return {
      googleOAuthEnabled: false,
      mfaTotpEnabled: true,
    };
  }

  async getGoogleOAuthUrl(_input: {
    redirectTo: string;
    codeChallenge: string;
  }): Promise<{ enabled: boolean; url?: string }> {
    throw new Error(
      'PROVIDER_DISABLED:Google OAuth belum diaktifkan di Supabase Auth Dashboard.'
    );
  }

  async exchangeGoogleOAuth(_input: {
    authCode?: string;
    codeVerifier?: string;
    accessToken?: string;
    refreshToken?: string;
  }): Promise<AuthRepoLoginResult> {
    throw new Error('INVALID_CREDENTIALS');
  }

  async listMfaStatus(userId: string): Promise<MfaRepoStatus> {
    const verified = (this.mfaFactorsByUser.get(userId) ?? [])
      .filter((f) => f.status === 'verified')
      .map((f) => ({
        id: f.id,
        friendlyName: f.friendlyName,
        status: f.status,
        createdAt: f.createdAt,
      }));
    return {
      enabled: verified.length > 0,
      factors: verified,
    };
  }

  async enrollMfaTotp(input: {
    userId: string;
    email: string;
    friendlyName?: string;
  }): Promise<MfaRepoEnrollResult> {
    const existing = (this.mfaFactorsByUser.get(input.userId) ?? []).filter(
      (f) => f.status === 'verified'
    );
    const factorId = `totp-${randomUUID()}`;
    const friendlyName = input.friendlyName?.trim() || 'Sahabat CPNS Authenticator';
    const secret = generateBase32Secret(20);
    const uri = buildTotpUri({ email: input.email, secret });
    const qrCode = await renderQrDataUrl(uri);

    existing.push({
      id: factorId,
      friendlyName,
      secret,
      status: 'unverified',
      createdAt: new Date().toISOString(),
    });
    this.mfaFactorsByUser.set(input.userId, existing);

    return { factorId, friendlyName, qrCode, secret, uri };
  }

  async verifyMfaTotp(input: {
    userId: string;
    factorId: string;
    code: string;
  }): Promise<MfaRepoVerifyResult> {
    const list = this.mfaFactorsByUser.get(input.userId) ?? [];
    const target = list.find((f) => f.id === input.factorId);
    if (!target) {
      throw new Error('NOT_FOUND');
    }
    if (!verifyTotpCode(target.secret, input.code)) {
      throw new Error('INVALID_OTP');
    }
    target.status = 'verified';
    const user = this.users.get(input.userId);
    if (!user) {
      throw new Error('NOT_FOUND');
    }
    return {
      verified: true,
      user,
      aal: 'aal2',
    };
  }

  async unenrollMfaTotp(input: { userId: string; factorId: string }): Promise<void> {
    const list = this.mfaFactorsByUser.get(input.userId) ?? [];
    const next = list.filter((f) => f.id !== input.factorId);
    if (next.length === list.length) {
      throw new Error('NOT_FOUND');
    }
    this.mfaFactorsByUser.set(input.userId, next);
  }

  async updateUserProfile(
    userId: string,
    patch: {
      selectedTrack: ApplicantTrack;
      educationLevel?: EducationLevel;
      major?: string;
    }
  ): Promise<UserProfileRecord | null> {
    const existing = this.users.get(userId);
    if (!existing) return null;
    const updated: UserProfileRecord = {
      ...existing,
      selectedTrack: patch.selectedTrack,
      educationLevel: patch.educationLevel ?? existing.educationLevel,
      major: patch.major ?? existing.major,
      onboardingCompleted: true,
    };
    this.users.set(userId, updated);
    return updated;
  }

  async getTopics(category?: TestCategory): Promise<LearningTopicRecord[]> {
    return this.topics
      .filter((t) => (!category ? true : t.category === category))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async getMaterials(params?: {
    category?: TestCategory;
    topicSlug?: string;
  }): Promise<LearningMaterialRecord[]> {
    return this.materials
      .filter((m) => {
        if (!m.isPublished) return false;
        if (params?.category && m.category !== params.category) return false;
        if (params?.topicSlug && m.topicSlug !== params.topicSlug) return false;
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async getPublishedPackages(): Promise<ExamPackageRecord[]> {
    return Array.from(this.packagesById.values())
      .filter((p) => p.isPublished)
      .sort(
        (a, b) =>
          (a.partNumber ?? 9999) - (b.partNumber ?? 9999) ||
          a.code.localeCompare(b.code)
      );
  }

  async getPackageWithQuestions(packageId: string) {
    const examPackage = this.packagesById.get(packageId);
    if (!examPackage || !examPackage.isPublished) return null;
    const questions = examPackage.questionRefs
      .slice()
      .sort((a, b) => a.questionNumber - b.questionNumber)
      .map((ref) => ({
        questionNumber: ref.questionNumber,
        question: this.questionsById.get(ref.questionId)!,
      }))
      .filter((item) => Boolean(item.question));
    return { examPackage, questions };
  }

  async findActiveAttempt(
    userId: string,
    packageId: string
  ): Promise<ExamAttemptRecord | null> {
    const matches = Array.from(this.attempts.values())
      .filter(
        (a) =>
          a.userId === userId &&
          a.packageId === packageId &&
          a.status === 'IN_PROGRESS'
      )
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    return matches[0] ?? null;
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
    const attempt: ExamAttemptRecord = {
      id: randomUUID(),
      userId: input.userId,
      packageId: input.packageId,
      regulationId: input.regulationId,
      appliedTrack: input.appliedTrack,
      status: 'IN_PROGRESS',
      durationMinutes: input.durationMinutes,
      startedAt: input.startedAt,
      serverEndTime: input.serverEndTime,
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
    this.attempts.set(attempt.id, attempt);
    return attempt;
  }

  async getAttemptById(attemptId: string): Promise<ExamAttemptRecord | null> {
    return this.attempts.get(attemptId) ?? null;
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
    const existing = this.attempts.get(input.attemptId);
    if (!existing) {
      throw new Error('Attempt not found');
    }
    const updated: ExamAttemptRecord = {
      ...existing,
      status: 'SUBMITTED',
      submittedAt: input.submittedAt,
      scoreTwk: input.scoreTwk,
      scoreTiu: input.scoreTiu,
      scoreTkp: input.scoreTkp,
      totalScore: input.totalScore,
      isPassedTwk: input.isPassedTwk,
      isPassedTiu: input.isPassedTiu,
      isPassedTkp: input.isPassedTkp,
      isPassedPg: input.isPassedPg,
      answeredCount: input.answeredCount,
      totalTimeSpentSec: input.totalTimeSpentSec,
    };
    this.attempts.set(input.attemptId, updated);
    this.attemptAnswers.set(input.attemptId, input.gradedAnswers);
    return updated;
  }

  async getAttemptAnswers(attemptId: string): Promise<GradedAnswerRecord[]> {
    return this.attemptAnswers.get(attemptId) ?? [];
  }

  async searchFormations(query: FormationsQueryParams) {
    const all = applyFormationFilterAndSort(
      Array.from(this.formations.values()),
      query
    );
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    const offset = (page - 1) * limit;
    return {
      items: all.slice(offset, offset + limit),
      totalItems: all.length,
    };
  }

  async getFormationById(formationId: string): Promise<FormationRecord | null> {
    return this.formations.get(formationId) ?? null;
  }

  async getPinnedFormations(userId: string) {
    const pins = (this.pinnedByUser.get(userId) ?? [])
      .slice()
      .sort((a, b) => a.slotOrder - b.slotOrder);
    return pins
      .map((pin) => {
        const formation = this.formations.get(pin.formationId);
        return formation ? { pin, formation } : null;
      })
      .filter((x): x is { pin: PinnedFormationRecord; formation: FormationRecord } =>
        Boolean(x)
      );
  }

  async pinFormation(userId: string, formationId: string, isPrimary: boolean) {
    const current = (this.pinnedByUser.get(userId) ?? []).slice();
    const existingIdx = current.findIndex((p) => p.formationId === formationId);

    if (existingIdx === -1 && current.length >= 3) {
      throw new Error('PIN_LIMIT_REACHED');
    }

    if (isPrimary) {
      for (const item of current) {
        item.isPrimary = false;
      }
    }

    if (existingIdx >= 0) {
      current[existingIdx]!.isPrimary = isPrimary || current[existingIdx]!.isPrimary;
    } else {
      const nextSlot = (current.length + 1) as 1 | 2 | 3;
      current.push({
        id: randomUUID(),
        userId,
        formationId,
        isPrimary: isPrimary || current.length === 0,
        slotOrder: nextSlot,
        createdAt: new Date().toISOString(),
      });
    }

    // Pastikan primary di slot 1 dan slot terurut 1..3
    current.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.slotOrder - b.slotOrder);
    current.forEach((p, idx) => {
      p.slotOrder = (idx + 1) as 1 | 2 | 3;
    });
    if (current.length > 0 && !current.some((p) => p.isPrimary)) {
      current[0]!.isPrimary = true;
    }

    this.pinnedByUser.set(userId, current);
    return this.getPinnedFormations(userId);
  }

  async unpinFormation(userId: string, formationId: string) {
    const remaining = (this.pinnedByUser.get(userId) ?? []).filter(
      (p) => p.formationId !== formationId
    );
    remaining.forEach((p, idx) => {
      p.slotOrder = (idx + 1) as 1 | 2 | 3;
    });
    if (remaining.length > 0 && !remaining.some((p) => p.isPrimary)) {
      remaining[0]!.isPrimary = true;
    }
    this.pinnedByUser.set(userId, remaining);
    return this.getPinnedFormations(userId);
  }

  async getRankingSnapshots(
    packageId: string,
    formationIds: string[]
  ): Promise<SeedRankingSnapshot[]> {
    return SEED_RANKING_SNAPSHOTS.filter(
      (s) => s.packageId === packageId && formationIds.includes(s.formationId)
    );
  }

  async listQuestionsByIds(ids: string[]): Promise<QuestionRecord[]> {
    return ids
      .map((id) => this.questionsById.get(id))
      .filter((q): q is QuestionRecord => Boolean(q));
  }

  async listAttemptsByUser(userId: string): Promise<ExamAttemptRecord[]> {
    return Array.from(this.attempts.values())
      .filter((a) => a.userId === userId)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  }

  async getDraftAnswers(attemptId: string): Promise<DraftAnswer[]> {
    const bucket = this.draftAnswers.get(attemptId);
    if (!bucket) return [];
    return Array.from(bucket.values()).sort(
      (a, b) => a.questionNumber - b.questionNumber
    );
  }

  async upsertDraftAnswer(attemptId: string, draft: DraftAnswer): Promise<void> {
    let bucket = this.draftAnswers.get(attemptId);
    if (!bucket) {
      bucket = new Map();
      this.draftAnswers.set(attemptId, bucket);
    }
    bucket.set(draft.questionId, draft);
  }

  async getTopicQuestionCounts(): Promise<{ countsByTopicId: Record<string, number> }> {
    const countsByTopicId: Record<string, number> = {};
    for (const q of this.questionsById.values()) {
      countsByTopicId[q.topicId] = (countsByTopicId[q.topicId] ?? 0) + 1;
    }
    return { countsByTopicId };
  }

  async listDrillingQuestionPool(
    topicIds: string[]
  ): Promise<DrillingPoolQuestionMeta[]> {
    const set = new Set(topicIds);
    const out: DrillingPoolQuestionMeta[] = [];
    for (const q of this.questionsById.values()) {
      if (set.has(q.topicId)) {
        out.push({
          id: q.id,
          topicId: q.topicId,
          category: q.category,
          subTopicTag: q.subTopicTag,
          difficulty: q.difficulty,
        });
      }
    }
    return out;
  }

  async listDrillingSessionRefs(
    userId: string,
    limit = 30
  ): Promise<DrillingSessionRefRecord[]> {
    return Array.from(this.drillingSessions.values())
      .reverse()
      .filter((s) => s.userId === userId)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
      .slice(0, limit)
      .map((s) => ({
        id: s.id,
        questionRefs: s.questionRefs,
        createdAt: s.startedAt,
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
    const rec: StoredDrillingSession = {
      id: input.id,
      userId: input.userId,
      title: input.title,
      categories: input.categories,
      selectedTopicSlugs: input.selectedTopicSlugs,
      timingMode: input.timingMode,
      durationMinutes: input.durationMinutes,
      perQuestionSeconds: input.perQuestionSeconds,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      questionRefs: input.questionRefs,
      drafts: {},
      gradedSummary: null,
      startedAt: input.startedAt,
      serverEndTime: input.serverEndTime,
      submittedAt: null,
    };
    this.drillingSessions.set(rec.id, rec);
    return rec;
  }

  async getActiveDrillingSessionRecord(
    userId: string
  ): Promise<StoredDrillingSession | null> {
    const active = Array.from(this.drillingSessions.values())
      .filter((s) => s.userId === userId && s.status === 'IN_PROGRESS')
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    return active[0] ?? null;
  }

  async getDrillingSessionRecordById(
    sessionId: string
  ): Promise<StoredDrillingSession | null> {
    return this.drillingSessions.get(sessionId) ?? null;
  }

  async syncDrillingDraftRecord(
    sessionId: string,
    draft: DraftAnswer,
    currentIndex?: number
  ): Promise<void> {
    const rec = this.drillingSessions.get(sessionId);
    if (!rec || rec.status !== 'IN_PROGRESS') return;
    rec.drafts[draft.questionId] = draft;
    if (typeof currentIndex === 'number') {
      rec.currentIndex = currentIndex;
    }
  }

  async updateDrillingIndexRecord(
    sessionId: string,
    currentIndex: number
  ): Promise<void> {
    const rec = this.drillingSessions.get(sessionId);
    if (!rec || rec.status !== 'IN_PROGRESS') return;
    rec.currentIndex = currentIndex;
  }

  async abandonDrillingSessionRecord(sessionId: string): Promise<void> {
    const rec = this.drillingSessions.get(sessionId);
    if (!rec || rec.status !== 'IN_PROGRESS') return;
    rec.status = 'ABANDONED';
  }

  async completeDrillingSessionRecord(input: {
    sessionId: string;
    submittedAt: string;
    draftsJson: Record<string, DraftAnswer>;
    gradedSummary: DrillingGradedSummary;
  }): Promise<StoredDrillingSession> {
    const rec = this.drillingSessions.get(input.sessionId);
    if (!rec) throw new Error('NOT_FOUND');
    if (rec.status !== 'IN_PROGRESS') throw new Error('ATTEMPT_ALREADY_SUBMITTED');
    rec.status = 'SUBMITTED';
    rec.drafts = input.draftsJson;
    rec.gradedSummary = input.gradedSummary;
    rec.submittedAt = input.submittedAt;
    return rec;
  }

  async listDrillingHistoryRecords(userId: string): Promise<DrillingHistoryItem[]> {
    return Array.from(this.drillingSessions.values())
      .filter((s) => s.userId === userId && s.status === 'SUBMITTED' && s.gradedSummary)
      .sort(
        (a, b) =>
          Date.parse(b.submittedAt ?? b.startedAt) -
          Date.parse(a.submittedAt ?? a.startedAt)
      )
      .map((s) => ({
        sessionId: s.id,
        title: s.title,
        categories: s.categories,
        selectedTopicSlugs: s.selectedTopicSlugs,
        timingMode: s.timingMode,
        durationMinutes: s.durationMinutes,
        perQuestionSeconds: s.perQuestionSeconds,
        status: s.status,
        startedAt: s.startedAt,
        submittedAt: s.submittedAt,
        totalQuestions: s.gradedSummary!.totalQuestions,
        answeredCount: s.gradedSummary!.answeredCount,
        obtainedScore: s.gradedSummary!.obtainedScore,
        maxScore: s.gradedSummary!.maxScore,
        accuracyPercent: s.gradedSummary!.accuracyPercent,
        avgSecPerQuestion: s.gradedSummary!.avgSecPerQuestion,
      }));
  }

  private ensureLocalEntitlement(userId: string): UserEntitlementRecord {
    const user = this.users.get(userId);
    if (isFullAccessEmail(user?.email)) {
      const full = buildFullAccessEntitlement(
        userId,
        Array.from(this.packagesById.keys())
      );
      this.entitlementsByUser.set(userId, full);
      return {
        ...full,
        unlockedPackageIds: full.unlockedPackageIds.slice(),
      };
    }
    const existing = this.entitlementsByUser.get(userId);
    if (existing) {
      return {
        ...existing,
        unlockedPackageIds: existing.unlockedPackageIds.slice(),
      };
    }
    const created: UserEntitlementRecord = {
      userId,
      hasAllAccess: false,
      tryoutQuota: 0,
      drillingQuota: 0,
      hasUnlimitedDrilling: false,
      unlockedPackageIds: [],
      updatedAt: new Date().toISOString(),
    };
    this.entitlementsByUser.set(userId, created);
    return {
      ...created,
      unlockedPackageIds: [],
    };
  }

  async getUserEntitlement(userId: string): Promise<UserEntitlementRecord> {
    return this.ensureLocalEntitlement(userId);
  }

  async claimTryoutPackageQuota(userId: string, packageId: string) {
    const ent = this.ensureLocalEntitlement(userId);
    if (ent.hasAllAccess || ent.unlockedPackageIds.includes(packageId)) {
      return { unlocked: true, consumedQuota: false, entitlement: ent };
    }
    if (ent.tryoutQuota <= 0) {
      return { unlocked: false, consumedQuota: false, entitlement: ent };
    }
    const next: UserEntitlementRecord = {
      ...ent,
      tryoutQuota: ent.tryoutQuota - 1,
      unlockedPackageIds: [...ent.unlockedPackageIds, packageId],
      updatedAt: new Date().toISOString(),
    };
    this.entitlementsByUser.set(userId, next);
    return {
      unlocked: true,
      consumedQuota: true,
      entitlement: { ...next, unlockedPackageIds: next.unlockedPackageIds.slice() },
    };
  }

  async consumeDrillingQuota(userId: string) {
    const ent = this.ensureLocalEntitlement(userId);
    if (ent.hasAllAccess || ent.hasUnlimitedDrilling) {
      return { allowed: true, consumedQuota: false, entitlement: ent };
    }
    if (ent.drillingQuota <= 0) {
      return { allowed: false, consumedQuota: false, entitlement: ent };
    }
    const next: UserEntitlementRecord = {
      ...ent,
      drillingQuota: ent.drillingQuota - 1,
      updatedAt: new Date().toISOString(),
    };
    this.entitlementsByUser.set(userId, next);
    return {
      allowed: true,
      consumedQuota: true,
      entitlement: { ...next, unlockedPackageIds: next.unlockedPackageIds.slice() },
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
    const tx: TransactionRecord = {
      id: input.id,
      orderId: input.orderId,
      userId: input.userId,
      packageCode: input.packageCode,
      quotaGranted: input.quotaGranted,
      drillingQuotaGranted: input.drillingQuotaGranted,
      grantUnlimitedDrilling: input.grantUnlimitedDrilling,
      grantAllAccess: input.grantAllAccess,
      amount: input.amount,
      status: 'pending',
      paymentMethod: input.paymentMethod,
      paymentPayload: input.paymentPayload,
      paidAt: null,
      createdAt: new Date().toISOString(),
    };
    this.transactionsById.set(tx.id, tx);
    this.orderIdToTxId.set(tx.orderId, tx.id);
    return { ...tx };
  }

  async listUserTransactions(userId: string, limit = 20): Promise<TransactionRecord[]> {
    return Array.from(this.transactionsById.values())
      .filter((t) => t.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, limit)
      .map((t) => ({ ...t }));
  }

  async getTransactionByOrderId(orderId: string): Promise<TransactionRecord | null> {
    const id = this.orderIdToTxId.get(orderId);
    if (!id) return null;
    const found = this.transactionsById.get(id);
    return found ? { ...found } : null;
  }

  async markTransactionPaidAndGrant(
    orderId: string,
    paymentPayload: Record<string, unknown> = {}
  ) {
    const id = this.orderIdToTxId.get(orderId);
    const tx = id ? this.transactionsById.get(id) : undefined;
    if (!tx) throw new Error('TRANSACTION_NOT_FOUND');

    const currentEnt = this.ensureLocalEntitlement(tx.userId);
    if (tx.status !== 'pending') {
      return { transaction: { ...tx }, entitlement: currentEnt, newlyPaid: false };
    }

    tx.status = 'paid';
    tx.paidAt = new Date().toISOString();
    tx.paymentPayload = {
      ...(tx.paymentPayload ?? {}),
      ...paymentPayload,
    };
    const nextEnt: UserEntitlementRecord = {
      ...currentEnt,
      hasAllAccess: currentEnt.hasAllAccess || tx.grantAllAccess,
      tryoutQuota: currentEnt.tryoutQuota + tx.quotaGranted,
      drillingQuota: currentEnt.drillingQuota + tx.drillingQuotaGranted,
      hasUnlimitedDrilling:
        currentEnt.hasUnlimitedDrilling ||
        tx.grantUnlimitedDrilling ||
        tx.grantAllAccess,
      updatedAt: new Date().toISOString(),
    };
    this.entitlementsByUser.set(tx.userId, nextEnt);
    return {
      transaction: { ...tx },
      entitlement: {
        ...nextEnt,
        unlockedPackageIds: nextEnt.unlockedPackageIds.slice(),
      },
      newlyPaid: true,
    };
  }

  async updateTransactionStatus(input: {
    orderId: string;
    status: 'failed' | 'expired';
    paymentPayload?: Record<string, unknown>;
  }) {
    const id = this.orderIdToTxId.get(input.orderId);
    const tx = id ? this.transactionsById.get(id) : undefined;
    if (!tx) throw new Error('TRANSACTION_NOT_FOUND');
    if (tx.status === 'pending') {
      tx.status = input.status;
      tx.paymentPayload = {
        ...(tx.paymentPayload ?? {}),
        ...(input.paymentPayload ?? {}),
      };
    }
    return {
      transaction: { ...tx },
      entitlement: this.ensureLocalEntitlement(tx.userId),
    };
  }
}

export class PrismaAppRepository implements AppRepository {
  public readonly mode = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  async getRegulations(fiscalYear = 2026): Promise<ExamRegulationRecord[]> {
    const rows = await this.prisma.examRegulation.findMany({
      where: { fiscalYear, isActive: true },
      orderBy: { track: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      fiscalYear: r.fiscalYear,
      track: r.track,
      label: r.label,
      description: r.description,
      durationMinutes: r.durationMinutes,
      totalQuestions: r.totalQuestions,
      pgTwk: r.pgTwk,
      pgTiu: r.pgTiu,
      pgTkp: r.pgTkp,
      pgTotalMin: r.pgTotalMin,
      isActive: r.isActive,
    }));
  }

  async getRegulationByTrack(
    track: ApplicantTrack,
    fiscalYear = 2026
  ): Promise<ExamRegulationRecord | null> {
    const r = await this.prisma.examRegulation.findUnique({
      where: { fiscalYear_track: { fiscalYear, track } },
    });
    if (!r || !r.isActive) return null;
    return {
      id: r.id,
      fiscalYear: r.fiscalYear,
      track: r.track,
      label: r.label,
      description: r.description,
      durationMinutes: r.durationMinutes,
      totalQuestions: r.totalQuestions,
      pgTwk: r.pgTwk,
      pgTiu: r.pgTiu,
      pgTkp: r.pgTkp,
      pgTotalMin: r.pgTotalMin,
      isActive: r.isActive,
    };
  }

  async getUserById(userId: string): Promise<UserProfileRecord | null> {
    const u = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      selectedTrack: u.selectedTrack,
      educationLevel: u.educationLevel,
      major: u.major,
      onboardingCompleted: u.onboardingCompleted,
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
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) {
      throw new Error('EMAIL_ALREADY_EXISTS');
    }

    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(input.password, salt, 64).toString('hex');
    const u = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        fullName: input.fullName.trim(),
        authProvider: `local:${salt}:${hash}`,
        selectedTrack: 'UMUM',
        educationLevel: input.educationLevel ?? null,
        major: input.major?.trim() || null,
        onboardingCompleted: false,
      },
    });
    return {
      user: {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        selectedTrack: u.selectedTrack,
        educationLevel: u.educationLevel,
        major: u.major,
        onboardingCompleted: u.onboardingCompleted,
      },
      mfaRequired: false,
      mfaFactorId: null,
      aal: 'aal1',
    };
  }

  async authenticateWithPassword(
    email: string,
    password: string
  ): Promise<AuthRepoLoginResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const u = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (!u || !u.authProvider.startsWith('local:')) {
      throw new Error('INVALID_CREDENTIALS');
    }
    const [, salt, expectedHex] = u.authProvider.split(':');
    if (!salt || !expectedHex) {
      throw new Error('INVALID_CREDENTIALS');
    }
    const actualBuf = scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (
      actualBuf.length !== expectedBuf.length ||
      !timingSafeEqual(actualBuf, expectedBuf)
    ) {
      throw new Error('INVALID_CREDENTIALS');
    }
    return {
      user: {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        selectedTrack: u.selectedTrack,
        educationLevel: u.educationLevel,
        major: u.major,
        onboardingCompleted: u.onboardingCompleted,
      },
      mfaRequired: false,
      mfaFactorId: null,
      aal: 'aal1',
    };
  }

  async requestPasswordReset(_email: string, _redirectTo?: string): Promise<void> {
    // Password reset requires Supabase Auth mode
  }

  async getAuthCapabilities(): Promise<AuthRepoCapabilities> {
    return { googleOAuthEnabled: false, mfaTotpEnabled: false };
  }

  async getGoogleOAuthUrl(): Promise<{ enabled: boolean; url?: string }> {
    throw new Error(
      'PROVIDER_DISABLED:Google OAuth hanya aktif pada mode Supabase Auth.'
    );
  }

  async exchangeGoogleOAuth(): Promise<AuthRepoLoginResult> {
    throw new Error('INVALID_CREDENTIALS');
  }

  async listMfaStatus(): Promise<MfaRepoStatus> {
    return { enabled: false, factors: [] };
  }

  async enrollMfaTotp(): Promise<MfaRepoEnrollResult> {
    throw new Error('VALIDATION_ERROR:Authenticator MFA membutuhkan mode Supabase Auth.');
  }

  async verifyMfaTotp(): Promise<MfaRepoVerifyResult> {
    throw new Error('INVALID_OTP');
  }

  async unenrollMfaTotp(): Promise<void> {
    throw new Error('NOT_FOUND');
  }

  async updateUserProfile(
    userId: string,
    patch: {
      selectedTrack: ApplicantTrack;
      educationLevel?: EducationLevel;
      major?: string;
    }
  ): Promise<UserProfileRecord | null> {
    const u = await this.prisma.user.update({
      where: { id: userId },
      data: {
        selectedTrack: patch.selectedTrack,
        ...(patch.educationLevel !== undefined
          ? { educationLevel: patch.educationLevel }
          : {}),
        ...(patch.major !== undefined ? { major: patch.major } : {}),
        onboardingCompleted: true,
      },
    });
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      selectedTrack: u.selectedTrack,
      educationLevel: u.educationLevel,
      major: u.major,
      onboardingCompleted: u.onboardingCompleted,
    };
  }

  async getTopics(category?: TestCategory): Promise<LearningTopicRecord[]> {
    const rows = await this.prisma.learningTopic.findMany({
      where: category ? { category } : undefined,
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map((t) => ({
      id: t.id,
      category: t.category,
      slug: t.slug,
      name: t.name,
      parentGroup: t.parentGroup,
      description: t.description,
      sortOrder: t.sortOrder,
      is2026Priority: t.is2026Priority,
    }));
  }

  async getMaterials(params?: {
    category?: TestCategory;
    topicSlug?: string;
  }): Promise<LearningMaterialRecord[]> {
    const rows = await this.prisma.learningMaterial.findMany({
      where: {
        isPublished: true,
        ...(params?.category || params?.topicSlug
          ? {
              topic: {
                ...(params.category ? { category: params.category } : {}),
                ...(params.topicSlug ? { slug: params.topicSlug } : {}),
              },
            }
          : {}),
      },
      include: { topic: true },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map((m) => ({
      id: m.id,
      topicId: m.topicId,
      topicSlug: m.topic.slug,
      category: m.topic.category,
      slug: m.slug,
      title: m.title,
      summary: m.summary,
      contentMarkdown: m.contentMarkdown,
      cheatsheetMarkdown: m.cheatsheetMarkdown,
      estimatedReadMinutes: m.estimatedReadMinutes,
      sortOrder: m.sortOrder,
      isPublished: m.isPublished,
    }));
  }

  async getPublishedPackages(): Promise<ExamPackageRecord[]> {
    const rows = await this.prisma.examPackage.findMany({
      where: { isPublished: true },
      orderBy: [{ partNumber: 'asc' }, { code: 'asc' }],
      include: {
        questions: {
          orderBy: { questionNumber: 'asc' },
          select: { questionNumber: true, questionId: true },
        },
      },
    });
    return rows.map((pkg) => ({
      id: pkg.id,
      code: pkg.code,
      title: pkg.title,
      description: pkg.description,
      mode: pkg.mode,
      bundleId: (pkg.bundleId as ExamPackageRecord['bundleId']) ?? undefined,
      partNumber: pkg.partNumber ?? undefined,
      packageNumber: pkg.packageNumber ?? pkg.partNumber ?? undefined,
      isFree: pkg.isFree || pkg.code === 'SKD-2026-PART-01',
      totalQuestions: pkg.totalQuestions,
      twkCount: pkg.twkCount,
      tiuCount: pkg.tiuCount,
      tkpCount: pkg.tkpCount,
      scheduledStartAt: pkg.scheduledStartAt?.toISOString() ?? null,
      scheduledEndAt: pkg.scheduledEndAt?.toISOString() ?? null,
      isPublished: pkg.isPublished,
      questionRefs: pkg.questions.map((pq) => ({
        questionNumber: pq.questionNumber,
        questionId: pq.questionId,
      })),
    }));
  }

  async getPackageWithQuestions(packageId: string) {
    const pkg = await this.prisma.examPackage.findUnique({
      where: { id: packageId },
      include: {
        questions: {
          orderBy: { questionNumber: 'asc' },
          include: {
            question: {
              include: { topic: true, options: true },
            },
          },
        },
      },
    });
    if (!pkg || !pkg.isPublished) return null;

    const examPackage: ExamPackageRecord = {
      id: pkg.id,
      code: pkg.code,
      title: pkg.title,
      description: pkg.description,
      mode: pkg.mode,
      bundleId: (pkg.bundleId as ExamPackageRecord['bundleId']) ?? undefined,
      partNumber: pkg.partNumber ?? undefined,
      packageNumber: pkg.packageNumber ?? pkg.partNumber ?? undefined,
      isFree: pkg.isFree || pkg.code === 'SKD-2026-PART-01',
      totalQuestions: pkg.totalQuestions,
      twkCount: pkg.twkCount,
      tiuCount: pkg.tiuCount,
      tkpCount: pkg.tkpCount,
      scheduledStartAt: pkg.scheduledStartAt?.toISOString() ?? null,
      scheduledEndAt: pkg.scheduledEndAt?.toISOString() ?? null,
      isPublished: pkg.isPublished,
      questionRefs: pkg.questions.map((pq) => ({
        questionNumber: pq.questionNumber,
        questionId: pq.questionId,
      })),
    };

    const questions = pkg.questions.map((pq) => ({
      questionNumber: pq.questionNumber,
      question: {
        id: pq.question.id,
        topicId: pq.question.topicId,
        topicSlug: pq.question.topic.slug,
        topicName: pq.question.topic.name,
        category: pq.question.category,
        subTopicTag: pq.question.subTopicTag,
        difficulty: pq.question.difficulty as 1 | 2 | 3,
        questionText: pq.question.questionText,
        imageUrl: pq.question.imageUrl,
        explanationMarkdown: pq.question.explanationMarkdown,
        isMiniQuizOnly: pq.question.isMiniQuizOnly,
        options: pq.question.options.map((o) => ({
          optionKey: o.optionKey,
          optionText: o.optionText,
          imageUrl: o.imageUrl,
          isCorrect: o.isCorrect,
          scoreWeight: o.scoreWeight,
          rationale: o.rationale,
        })),
      },
    }));

    return { examPackage, questions };
  }

  async findActiveAttempt(
    userId: string,
    packageId: string
  ): Promise<ExamAttemptRecord | null> {
    const a = await this.prisma.examAttempt.findFirst({
      where: { userId, packageId, status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });
    if (!a) return null;
    return this.mapAttempt(a);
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
    const a = await this.prisma.examAttempt.create({
      data: {
        userId: input.userId,
        packageId: input.packageId,
        regulationId: input.regulationId,
        appliedTrack: input.appliedTrack,
        durationMinutes: input.durationMinutes,
        startedAt: new Date(input.startedAt),
        serverEndTime: new Date(input.serverEndTime),
      },
    });
    return this.mapAttempt(a);
  }

  async getAttemptById(attemptId: string): Promise<ExamAttemptRecord | null> {
    const a = await this.prisma.examAttempt.findUnique({ where: { id: attemptId } });
    return a ? this.mapAttempt(a) : null;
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
    return this.prisma.$transaction(async (tx) => {
      const updatedCount = await tx.examAttempt.updateMany({
        where: { id: input.attemptId, status: 'IN_PROGRESS' },
        data: {
          status: 'SUBMITTED',
          submittedAt: new Date(input.submittedAt),
          scoreTwk: input.scoreTwk,
          scoreTiu: input.scoreTiu,
          scoreTkp: input.scoreTkp,
          totalScore: input.totalScore,
          isPassedTwk: input.isPassedTwk,
          isPassedTiu: input.isPassedTiu,
          isPassedTkp: input.isPassedTkp,
          isPassedPg: input.isPassedPg,
          answeredCount: input.answeredCount,
          totalTimeSpentSec: input.totalTimeSpentSec,
        },
      });

      if (updatedCount.count === 0) {
        throw new Error('ATTEMPT_ALREADY_SUBMITTED');
      }

      await tx.attemptAnswer.deleteMany({
        where: { attemptId: input.attemptId },
      });

      if (input.gradedAnswers.length > 0) {
        await tx.attemptAnswer.createMany({
          data: input.gradedAnswers.map((ans) => ({
            attemptId: input.attemptId,
            questionId: ans.questionId,
            questionNumber: ans.questionNumber,
            selectedOption: ans.selectedOption,
            isDoubtful: ans.isDoubtful,
            timeSpentSec: ans.timeSpentSec,
            awardedScore: ans.awardedScore,
            isCorrect: ans.isCorrect,
            lastSyncedAt: new Date(input.submittedAt),
          })),
        });
      }

      await tx.examDraftAnswer.deleteMany({
        where: { attemptId: input.attemptId },
      });

      const finalAttempt = await tx.examAttempt.findUniqueOrThrow({
        where: { id: input.attemptId },
      });
      return this.mapAttempt(finalAttempt);
    });
  }

  async getAttemptAnswers(attemptId: string): Promise<GradedAnswerRecord[]> {
    const rows = await this.prisma.attemptAnswer.findMany({
      where: { attemptId },
      orderBy: { questionNumber: 'asc' },
    });
    return rows.map((r) => ({
      questionId: r.questionId,
      questionNumber: r.questionNumber,
      selectedOption: r.selectedOption as OptionKey | null,
      isDoubtful: r.isDoubtful,
      timeSpentSec: r.timeSpentSec,
      awardedScore: r.awardedScore,
      isCorrect: r.isCorrect,
    }));
  }

  async searchFormations(query: FormationsQueryParams) {
    const rows = await this.prisma.formation.findMany({
      where: {
        fiscalYear: 2026,
        isActive: true,
        ...(query.edu ? { educationLevel: query.edu } : {}),
        ...(query.institutionType ? { institutionType: query.institutionType } : {}),
        ...(query.type ? { needType: query.type } : {}),
      },
    });

    const mapped: FormationRecord[] = rows.map((f) => ({
      id: f.id,
      fiscalYear: f.fiscalYear,
      institutionCode: f.institutionCode,
      institutionName: f.institutionName,
      institutionType: f.institutionType,
      workUnit: f.workUnit,
      positionName: f.positionName,
      educationLevel: f.educationLevel,
      majors: f.majors,
      needType: f.needType,
      placementLocation: f.placementLocation,
      province: f.province,
      quota: f.quota,
      estimatedApplicants: f.estimatedApplicants,
      tighteningRatio: Number(f.tighteningRatio),
      salaryMin: f.salaryMin,
      salaryMax: f.salaryMax,
      jobDescription: f.jobDescription,
      specialRequirements: f.specialRequirements,
      maxAgeYears: f.maxAgeYears,
      requiresStr: f.requiresStr,
      englishCertMin: f.englishCertMin,
      isActive: f.isActive,
    }));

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
    const f = await this.prisma.formation.findUnique({ where: { id: formationId } });
    if (!f) return null;
    return {
      id: f.id,
      fiscalYear: f.fiscalYear,
      institutionCode: f.institutionCode,
      institutionName: f.institutionName,
      institutionType: f.institutionType,
      workUnit: f.workUnit,
      positionName: f.positionName,
      educationLevel: f.educationLevel,
      majors: f.majors,
      needType: f.needType,
      placementLocation: f.placementLocation,
      province: f.province,
      quota: f.quota,
      estimatedApplicants: f.estimatedApplicants,
      tighteningRatio: Number(f.tighteningRatio),
      salaryMin: f.salaryMin,
      salaryMax: f.salaryMax,
      jobDescription: f.jobDescription,
      specialRequirements: f.specialRequirements,
      maxAgeYears: f.maxAgeYears,
      requiresStr: f.requiresStr,
      englishCertMin: f.englishCertMin,
      isActive: f.isActive,
    };
  }

  async getPinnedFormations(userId: string) {
    const rows = await this.prisma.userPinnedFormation.findMany({
      where: { userId },
      include: { formation: true },
      orderBy: { slotOrder: 'asc' },
    });
    return rows.map((r) => ({
      pin: {
        id: r.id,
        userId: r.userId,
        formationId: r.formationId,
        isPrimary: r.isPrimary,
        slotOrder: r.slotOrder as 1 | 2 | 3,
        createdAt: r.createdAt.toISOString(),
      },
      formation: {
        id: r.formation.id,
        fiscalYear: r.formation.fiscalYear,
        institutionCode: r.formation.institutionCode,
        institutionName: r.formation.institutionName,
        institutionType: r.formation.institutionType,
        workUnit: r.formation.workUnit,
        positionName: r.formation.positionName,
        educationLevel: r.formation.educationLevel,
        majors: r.formation.majors,
        needType: r.formation.needType,
        placementLocation: r.formation.placementLocation,
        province: r.formation.province,
        quota: r.formation.quota,
        estimatedApplicants: r.formation.estimatedApplicants,
        tighteningRatio: Number(r.formation.tighteningRatio),
        salaryMin: r.formation.salaryMin,
        salaryMax: r.formation.salaryMax,
        jobDescription: r.formation.jobDescription,
        specialRequirements: r.formation.specialRequirements,
        maxAgeYears: r.formation.maxAgeYears,
        requiresStr: r.formation.requiresStr,
        englishCertMin: r.formation.englishCertMin,
        isActive: r.formation.isActive,
      },
    }));
  }

  async pinFormation(userId: string, formationId: string, isPrimary: boolean) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.userPinnedFormation.findMany({
        where: { userId },
        orderBy: { slotOrder: 'asc' },
      });
      const match = existing.find((e) => e.formationId === formationId);
      if (!match && existing.length >= 3) {
        throw new Error('PIN_LIMIT_REACHED');
      }
      if (isPrimary) {
        await tx.userPinnedFormation.updateMany({
          where: { userId },
          data: { isPrimary: false },
        });
      }
      if (match) {
        await tx.userPinnedFormation.update({
          where: { id: match.id },
          data: { isPrimary: isPrimary || match.isPrimary },
        });
      } else {
        await tx.userPinnedFormation.create({
          data: {
            userId,
            formationId,
            isPrimary: isPrimary || existing.length === 0,
            slotOrder: existing.length + 1,
          },
        });
      }
    });
    return this.getPinnedFormations(userId);
  }

  async unpinFormation(userId: string, formationId: string) {
    await this.prisma.userPinnedFormation.deleteMany({
      where: { userId, formationId },
    });
    const remaining = await this.prisma.userPinnedFormation.findMany({
      where: { userId },
      orderBy: { slotOrder: 'asc' },
    });
    for (let i = 0; i < remaining.length; i++) {
      await this.prisma.userPinnedFormation.update({
        where: { id: remaining[i]!.id },
        data: {
          slotOrder: i + 1,
          isPrimary: i === 0 ? true : remaining[i]!.isPrimary,
        },
      });
    }
    return this.getPinnedFormations(userId);
  }

  async getRankingSnapshots(
    packageId: string,
    formationIds: string[]
  ): Promise<SeedRankingSnapshot[]> {
    const snaps = await this.prisma.formationRankingSnapshot.findMany({
      where: {
        packageId,
        formationId: { in: formationIds },
      },
    });
    return snaps.map((s) => ({
      packageId: s.packageId,
      formationId: s.formationId,
      participantCount: s.participantCount,
      skbCutoffRank: s.skbCutoffRank,
      skbCutoffScore: s.skbCutoffScore,
      medianScore: s.medianScore,
      p90Score: s.p90Score,
      sampleCompetitorScores:
        SEED_RANKING_SNAPSHOTS.find((x) => x.formationId === s.formationId)
          ?.sampleCompetitorScores ?? [],
    }));
  }

  async listQuestionsByIds(ids: string[]): Promise<QuestionRecord[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.question.findMany({
      where: { id: { in: ids } },
      include: { topic: true, options: true },
    });
    const byId = new Map<string, QuestionRecord>();
    for (const q of rows) {
      byId.set(q.id, {
        id: q.id,
        topicId: q.topicId,
        topicSlug: q.topic.slug,
        topicName: q.topic.name,
        category: q.category,
        subTopicTag: q.subTopicTag,
        difficulty: q.difficulty as 1 | 2 | 3,
        questionText: q.questionText,
        imageUrl: q.imageUrl,
        explanationMarkdown: q.explanationMarkdown,
        isMiniQuizOnly: q.isMiniQuizOnly,
        options: q.options
          .slice()
          .sort((a, b) => a.optionKey.localeCompare(b.optionKey))
          .map((o) => ({
            optionKey: o.optionKey,
            optionText: o.optionText,
            imageUrl: o.imageUrl,
            isCorrect: o.isCorrect,
            scoreWeight: o.scoreWeight,
            rationale: o.rationale,
          })),
      });
    }
    return ids.map((id) => byId.get(id)).filter((q): q is QuestionRecord => Boolean(q));
  }

  async listAttemptsByUser(userId: string): Promise<ExamAttemptRecord[]> {
    const rows = await this.prisma.examAttempt.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
    });
    return rows.map((r) => this.mapAttempt(r));
  }

  async getDraftAnswers(attemptId: string): Promise<DraftAnswer[]> {
    const rows = await this.prisma.examDraftAnswer.findMany({
      where: { attemptId },
      orderBy: { questionNumber: 'asc' },
    });
    return rows.map((r) => ({
      questionId: r.questionId,
      questionNumber: r.questionNumber,
      option: (r.selectedOption as OptionKey | null) ?? null,
      isDoubtful: r.isDoubtful,
      timeSpentSec: r.timeSpentSec,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async upsertDraftAnswer(attemptId: string, draft: DraftAnswer): Promise<void> {
    await this.prisma.examDraftAnswer.upsert({
      where: {
        attemptId_questionId: { attemptId, questionId: draft.questionId },
      },
      update: {
        questionNumber: draft.questionNumber,
        selectedOption: draft.option,
        isDoubtful: draft.isDoubtful,
        timeSpentSec: draft.timeSpentSec,
        updatedAt: new Date(draft.updatedAt),
      },
      create: {
        attemptId,
        questionId: draft.questionId,
        questionNumber: draft.questionNumber,
        selectedOption: draft.option,
        isDoubtful: draft.isDoubtful,
        timeSpentSec: draft.timeSpentSec,
        updatedAt: new Date(draft.updatedAt),
      },
    });
  }

  async getTopicQuestionCounts(): Promise<{ countsByTopicId: Record<string, number> }> {
    const grouped = await this.prisma.question.groupBy({
      by: ['topicId'],
      where: { isActive: true },
      _count: { _all: true },
    });
    const countsByTopicId: Record<string, number> = {};
    for (const g of grouped) {
      countsByTopicId[g.topicId] = g._count._all;
    }
    return { countsByTopicId };
  }

  async listDrillingQuestionPool(
    topicIds: string[]
  ): Promise<DrillingPoolQuestionMeta[]> {
    if (topicIds.length === 0) return [];
    const rows = await this.prisma.question.findMany({
      where: { isActive: true, topicId: { in: topicIds } },
      select: {
        id: true,
        topicId: true,
        category: true,
        subTopicTag: true,
        difficulty: true,
      },
      orderBy: { id: 'asc' },
    });
    return rows;
  }

  async listDrillingSessionRefs(
    userId: string,
    limit = 30
  ): Promise<DrillingSessionRefRecord[]> {
    const rows = await this.prisma.drillingSession.findMany({
      where: { userId },
      select: {
        id: true,
        questionRefs: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'desc' }, { startedAt: 'desc' }],
      take: limit,
    });
    return rows.map((row) => ({
      id: row.id,
      questionRefs: Array.isArray(row.questionRefs)
        ? (row.questionRefs as unknown as DrillingSessionQuestionRef[])
        : [],
      createdAt: row.createdAt,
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
    const row = await this.prisma.drillingSession.create({
      data: {
        id: input.id,
        userId: input.userId,
        title: input.title,
        categories: input.categories,
        selectedTopicSlugs: input.selectedTopicSlugs,
        timingMode: input.timingMode,
        durationMinutes: input.durationMinutes,
        perQuestionSeconds: input.perQuestionSeconds,
        status: 'IN_PROGRESS',
        currentIndex: 0,
        questionRefs: JSON.parse(JSON.stringify(input.questionRefs)),
        draftsJson: {},
        startedAt: new Date(input.startedAt),
        serverEndTime: new Date(input.serverEndTime),
      },
    });
    return this.mapPrismaDrilling(row);
  }

  async getActiveDrillingSessionRecord(
    userId: string
  ): Promise<StoredDrillingSession | null> {
    const row = await this.prisma.drillingSession.findFirst({
      where: { userId, status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });
    return row ? this.mapPrismaDrilling(row) : null;
  }

  async getDrillingSessionRecordById(
    sessionId: string
  ): Promise<StoredDrillingSession | null> {
    const row = await this.prisma.drillingSession.findUnique({
      where: { id: sessionId },
    });
    return row ? this.mapPrismaDrilling(row) : null;
  }

  async syncDrillingDraftRecord(
    sessionId: string,
    draft: DraftAnswer,
    currentIndex?: number
  ): Promise<void> {
    const row = await this.prisma.drillingSession.findUnique({
      where: { id: sessionId },
      select: { status: true, draftsJson: true },
    });
    if (!row || row.status !== 'IN_PROGRESS') return;
    const existingDrafts =
      (row.draftsJson as unknown as Record<string, DraftAnswer>) ?? {};
    const nextDrafts = { ...existingDrafts, [draft.questionId]: draft };
    await this.prisma.drillingSession.update({
      where: { id: sessionId },
      data: {
        draftsJson: JSON.parse(JSON.stringify(nextDrafts)),
        ...(typeof currentIndex === 'number' ? { currentIndex } : {}),
      },
    });
  }

  async updateDrillingIndexRecord(
    sessionId: string,
    currentIndex: number
  ): Promise<void> {
    await this.prisma.drillingSession.updateMany({
      where: { id: sessionId, status: 'IN_PROGRESS' },
      data: { currentIndex },
    });
  }

  async abandonDrillingSessionRecord(sessionId: string): Promise<void> {
    await this.prisma.drillingSession.updateMany({
      where: { id: sessionId, status: 'IN_PROGRESS' },
      data: { status: 'ABANDONED' },
    });
  }

  async completeDrillingSessionRecord(input: {
    sessionId: string;
    submittedAt: string;
    draftsJson: Record<string, DraftAnswer>;
    gradedSummary: DrillingGradedSummary;
  }): Promise<StoredDrillingSession> {
    const res = await this.prisma.drillingSession.updateMany({
      where: { id: input.sessionId, status: 'IN_PROGRESS' },
      data: {
        status: 'SUBMITTED',
        draftsJson: JSON.parse(JSON.stringify(input.draftsJson)),
        gradedSummary: JSON.parse(JSON.stringify(input.gradedSummary)),
        submittedAt: new Date(input.submittedAt),
      },
    });
    if (res.count === 0) throw new Error('ATTEMPT_ALREADY_SUBMITTED');
    const updated = await this.prisma.drillingSession.findUniqueOrThrow({
      where: { id: input.sessionId },
    });
    return this.mapPrismaDrilling(updated);
  }

  async listDrillingHistoryRecords(userId: string): Promise<DrillingHistoryItem[]> {
    const rows = await this.prisma.drillingSession.findMany({
      where: { userId, status: 'SUBMITTED' },
      orderBy: { submittedAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => {
      const s = r.gradedSummary as unknown as DrillingGradedSummary | null;
      return {
        sessionId: r.id,
        title: r.title,
        categories: r.categories,
        selectedTopicSlugs: r.selectedTopicSlugs,
        timingMode: r.timingMode as DrillingTimingMode,
        durationMinutes: r.durationMinutes,
        perQuestionSeconds: r.perQuestionSeconds,
        status: 'SUBMITTED',
        startedAt: r.startedAt.toISOString(),
        submittedAt: r.submittedAt?.toISOString() ?? null,
        totalQuestions: s?.totalQuestions ?? 0,
        answeredCount: s?.answeredCount ?? 0,
        obtainedScore: s?.obtainedScore ?? 0,
        maxScore: s?.maxScore ?? 0,
        accuracyPercent: s?.accuracyPercent ?? 0,
        avgSecPerQuestion: s?.avgSecPerQuestion ?? 0,
      };
    });
  }

  private mapPrismaDrilling(row: {
    id: string;
    userId: string;
    title: string;
    categories: TestCategory[];
    selectedTopicSlugs: string[];
    timingMode: string;
    durationMinutes: number;
    perQuestionSeconds: number;
    status: string;
    currentIndex: number;
    questionRefs: unknown;
    draftsJson: unknown;
    gradedSummary: unknown;
    startedAt: Date;
    serverEndTime: Date;
    submittedAt: Date | null;
  }): StoredDrillingSession {
    return {
      id: row.id,
      userId: row.userId,
      title: row.title,
      categories: row.categories,
      selectedTopicSlugs: row.selectedTopicSlugs,
      timingMode: row.timingMode as DrillingTimingMode,
      durationMinutes: row.durationMinutes,
      perQuestionSeconds: row.perQuestionSeconds,
      status: row.status as StoredDrillingSession['status'],
      currentIndex: row.currentIndex,
      questionRefs: (row.questionRefs as DrillingSessionQuestionRef[]) ?? [],
      drafts: (row.draftsJson as Record<string, DraftAnswer>) ?? {},
      gradedSummary: (row.gradedSummary as DrillingGradedSummary | null) ?? null,
      startedAt: row.startedAt.toISOString(),
      serverEndTime: row.serverEndTime.toISOString(),
      submittedAt: row.submittedAt?.toISOString() ?? null,
    };
  }

  private mapAttempt(a: {
    id: string;
    userId: string;
    packageId: string;
    regulationId: string;
    appliedTrack: ApplicantTrack;
    status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';
    durationMinutes: number;
    startedAt: Date;
    serverEndTime: Date;
    submittedAt: Date | null;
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
  }): ExamAttemptRecord {
    return {
      id: a.id,
      userId: a.userId,
      packageId: a.packageId,
      regulationId: a.regulationId,
      appliedTrack: a.appliedTrack,
      status: a.status,
      durationMinutes: a.durationMinutes,
      startedAt: a.startedAt.toISOString(),
      serverEndTime: a.serverEndTime.toISOString(),
      submittedAt: a.submittedAt?.toISOString() ?? null,
      scoreTwk: a.scoreTwk,
      scoreTiu: a.scoreTiu,
      scoreTkp: a.scoreTkp,
      totalScore: a.totalScore,
      isPassedTwk: a.isPassedTwk,
      isPassedTiu: a.isPassedTiu,
      isPassedTkp: a.isPassedTkp,
      isPassedPg: a.isPassedPg,
      answeredCount: a.answeredCount,
      totalTimeSpentSec: a.totalTimeSpentSec,
    };
  }

  private mapPrismaEntitlement(row: {
    userId: string;
    hasAllAccess: boolean;
    tryoutQuota: number;
    drillingQuota: number;
    hasUnlimitedDrilling: boolean;
    unlockedPackageIds: string[];
    updatedAt: Date;
  }): UserEntitlementRecord {
    return {
      userId: row.userId,
      hasAllAccess: row.hasAllAccess,
      tryoutQuota: row.tryoutQuota,
      drillingQuota: row.drillingQuota,
      hasUnlimitedDrilling: row.hasUnlimitedDrilling,
      unlockedPackageIds: Array.isArray(row.unlockedPackageIds)
        ? row.unlockedPackageIds.slice()
        : [],
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapPrismaTransaction(row: {
    id: string;
    orderId: string;
    userId: string;
    packageCode: string;
    quotaGranted: number;
    drillingQuotaGranted: number;
    grantUnlimitedDrilling: boolean;
    grantAllAccess: boolean;
    amount: number;
    status: string;
    paymentMethod: string;
    paymentPayload: unknown;
    paidAt: Date | null;
    createdAt: Date;
  }): TransactionRecord {
    return {
      id: row.id,
      orderId: row.orderId,
      userId: row.userId,
      packageCode: row.packageCode as PackageBillingCode,
      quotaGranted: row.quotaGranted,
      drillingQuotaGranted: row.drillingQuotaGranted,
      grantUnlimitedDrilling: row.grantUnlimitedDrilling,
      grantAllAccess: row.grantAllAccess,
      amount: row.amount,
      status: row.status as TransactionRecord['status'],
      paymentMethod: row.paymentMethod,
      paymentPayload: (row.paymentPayload as Record<string, unknown>) ?? {},
      paidAt: row.paidAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async getUserEntitlement(userId: string): Promise<UserEntitlementRecord> {
    const row = await this.prisma.userEntitlement.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    if (!row.hasAllAccess || !row.hasUnlimitedDrilling) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      if (isFullAccessEmail(user?.email)) {
        const pkgs = await this.prisma.examPackage.findMany({
          select: { id: true },
        });
        const updated = await this.prisma.userEntitlement.update({
          where: { userId },
          data: {
            hasAllAccess: true,
            hasUnlimitedDrilling: true,
            tryoutQuota: Math.max(row.tryoutQuota, 999),
            drillingQuota: Math.max(row.drillingQuota, 999),
            unlockedPackageIds: pkgs.map((p) => p.id),
          },
        });
        return this.mapPrismaEntitlement(updated);
      }
    }
    return this.mapPrismaEntitlement(row);
  }

  async claimTryoutPackageQuota(userId: string, packageId: string) {
    return this.prisma.$transaction(async (tx) => {
      const ent = await tx.userEntitlement.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
      if (ent.hasAllAccess || ent.unlockedPackageIds.includes(packageId)) {
        return {
          unlocked: true,
          consumedQuota: false,
          entitlement: this.mapPrismaEntitlement(ent),
        };
      }
      if (ent.tryoutQuota <= 0) {
        return {
          unlocked: false,
          consumedQuota: false,
          entitlement: this.mapPrismaEntitlement(ent),
        };
      }
      const res = await tx.userEntitlement.updateMany({
        where: { userId, tryoutQuota: { gt: 0 } },
        data: {
          tryoutQuota: { decrement: 1 },
          unlockedPackageIds: { push: packageId },
        },
      });
      const latest = await tx.userEntitlement.findUniqueOrThrow({ where: { userId } });
      return {
        unlocked: res.count > 0 || latest.unlockedPackageIds.includes(packageId),
        consumedQuota: res.count > 0,
        entitlement: this.mapPrismaEntitlement(latest),
      };
    });
  }

  async consumeDrillingQuota(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const ent = await tx.userEntitlement.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
      if (ent.hasAllAccess || ent.hasUnlimitedDrilling) {
        return {
          allowed: true,
          consumedQuota: false,
          entitlement: this.mapPrismaEntitlement(ent),
        };
      }
      if (ent.drillingQuota <= 0) {
        return {
          allowed: false,
          consumedQuota: false,
          entitlement: this.mapPrismaEntitlement(ent),
        };
      }
      const res = await tx.userEntitlement.updateMany({
        where: { userId, drillingQuota: { gt: 0 } },
        data: { drillingQuota: { decrement: 1 } },
      });
      const latest = await tx.userEntitlement.findUniqueOrThrow({ where: { userId } });
      return {
        allowed: res.count > 0,
        consumedQuota: res.count > 0,
        entitlement: this.mapPrismaEntitlement(latest),
      };
    });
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
    const row = await this.prisma.transaction.create({
      data: {
        id: input.id,
        orderId: input.orderId,
        userId: input.userId,
        packageCode: input.packageCode,
        quotaGranted: input.quotaGranted,
        drillingQuotaGranted: input.drillingQuotaGranted,
        grantUnlimitedDrilling: input.grantUnlimitedDrilling,
        grantAllAccess: input.grantAllAccess,
        amount: input.amount,
        status: 'pending',
        paymentMethod: input.paymentMethod,
        paymentPayload: input.paymentPayload as object,
      },
    });
    return this.mapPrismaTransaction(row);
  }

  async listUserTransactions(userId: string, limit = 20): Promise<TransactionRecord[]> {
    const rows = await this.prisma.transaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map((r) => this.mapPrismaTransaction(r));
  }

  async getTransactionByOrderId(orderId: string): Promise<TransactionRecord | null> {
    const row = await this.prisma.transaction.findUnique({ where: { orderId } });
    return row ? this.mapPrismaTransaction(row) : null;
  }

  async markTransactionPaidAndGrant(
    orderId: string,
    paymentPayload: Record<string, unknown> = {}
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findUnique({ where: { orderId } });
      if (!existing) throw new Error('TRANSACTION_NOT_FOUND');

      const transitioned = await tx.transaction.updateMany({
        where: { id: existing.id, status: 'pending' },
        data: {
          status: 'paid',
          paidAt: new Date(),
          paymentPayload: {
            ...((existing.paymentPayload as Record<string, unknown>) ?? {}),
            ...paymentPayload,
          } as object,
        },
      });

      const currentEnt = await tx.userEntitlement.upsert({
        where: { userId: existing.userId },
        create: { userId: existing.userId },
        update: {},
      });

      const nextEnt =
        transitioned.count > 0
          ? await tx.userEntitlement.update({
              where: { userId: existing.userId },
              data: {
                hasAllAccess: currentEnt.hasAllAccess || existing.grantAllAccess,
                tryoutQuota: { increment: existing.quotaGranted },
                drillingQuota: { increment: existing.drillingQuotaGranted },
                hasUnlimitedDrilling:
                  currentEnt.hasUnlimitedDrilling ||
                  existing.grantUnlimitedDrilling ||
                  existing.grantAllAccess,
              },
            })
          : currentEnt;

      const latestTx = await tx.transaction.findUniqueOrThrow({ where: { id: existing.id } });
      return {
        transaction: this.mapPrismaTransaction(latestTx),
        entitlement: this.mapPrismaEntitlement(nextEnt),
        newlyPaid: transitioned.count > 0,
      };
    });
  }

  async updateTransactionStatus(input: {
    orderId: string;
    status: 'failed' | 'expired';
    paymentPayload?: Record<string, unknown>;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findUnique({
        where: { orderId: input.orderId },
      });
      if (!existing) throw new Error('TRANSACTION_NOT_FOUND');

      if (existing.status === 'pending') {
        await tx.transaction.updateMany({
          where: { id: existing.id, status: 'pending' },
          data: {
            status: input.status,
            paymentPayload: {
              ...((existing.paymentPayload as Record<string, unknown>) ?? {}),
              ...(input.paymentPayload ?? {}),
            } as object,
          },
        });
      }

      const [latestTx, ent] = await Promise.all([
        tx.transaction.findUniqueOrThrow({ where: { id: existing.id } }),
        tx.userEntitlement.upsert({
          where: { userId: existing.userId },
          create: { userId: existing.userId },
          update: {},
        }),
      ]);
      return {
        transaction: this.mapPrismaTransaction(latestTx),
        entitlement: this.mapPrismaEntitlement(ent),
      };
    });
  }
}

let singletonRepo: AppRepository | null = null;
let prismaGlobal: PrismaClient | undefined;

export async function getRepository(): Promise<AppRepository> {
  if (singletonRepo) return singletonRepo;

  const forceLocal = process.env.LOCAL_FALLBACK === 'true';
  const databaseUrl =
    process.env.DATABASE_URL?.trim() || process.env.POSTGRES_PRISMA_URL?.trim();
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseEdgeKey =
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!forceLocal && databaseUrl) {
    const { PrismaClient: PrismaCtor } = await import('@prisma/client');
    prismaGlobal ??= new PrismaCtor();
    singletonRepo = new PrismaAppRepository(prismaGlobal);
    return singletonRepo;
  }

  if (!forceLocal && supabaseUrl && supabaseEdgeKey) {
    const { SupabaseEdgeRepository } = await import('./supabase-edge-repo.js');
    singletonRepo = new SupabaseEdgeRepository(supabaseUrl, supabaseEdgeKey);
    return singletonRepo;
  }

  singletonRepo = new LocalSeedRepository();
  return singletonRepo;
}

export function resetRepositoryForTests(repo?: AppRepository): void {
  singletonRepo = repo ?? new LocalSeedRepository();
}
