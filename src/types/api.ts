import type {
  ApplicantTrack,
  AttemptStatus,
  DraftAnswer,
  EducationLevel,
  ExamRegulationRecord,
  FormationNeedType,
  FormationRecord,
  InstitutionType,
  MasteryStatus,
  OptionKey,
  PackageBillingCode,
  TransactionRecord,
  TestCategory,
  TryoutMode,
  UserEntitlementRecord,
  UserProfileRecord,
} from './domain.js';

export interface ApiErrorResponse {
  error: {
    code:
      | 'VALIDATION_ERROR'
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'PAYMENT_REQUIRED'
      | 'NOT_FOUND'
      | 'EXAM_EXPIRED'
      | 'ATTEMPT_ALREADY_SUBMITTED'
      | 'PIN_LIMIT_REACHED'
      | 'CONFLICT'
      | 'INTERNAL_ERROR';
    message: string;
    details?: unknown;
  };
}

// ============================================================================
// EPIC 0: AUTENTIKASI PORTAL PESERTA
// ============================================================================

export type AuthActionType =
  | 'login'
  | 'register'
  | 'logout'
  | 'forgot'
  | 'oauthGoogleUrl'
  | 'oauthExchange'
  | 'mfaEnroll'
  | 'mfaVerify'
  | 'mfaUnenroll'
  | 'mfaStatus';

export interface AuthMfaFactorInfo {
  id: string;
  friendlyName: string;
  status: 'verified' | 'unverified';
  createdAt: string;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  mfaRequired?: boolean;
  mfaFactorId?: string | null;
  pendingEmail?: string | null;
  aal?: 'aal1' | 'aal2';
  mfaEnabled?: boolean;
  mfaFactors?: AuthMfaFactorInfo[];
  googleOAuthEnabled?: boolean;
  user: UserProfileRecord | null;
  appliedRegulation: ExamRegulationRecord | null;
  authMode: 'supabase' | 'local';
}

export interface AuthLoginRequest {
  action: 'login';
  email: string;
  password: string;
}

export interface AuthRegisterRequest {
  action: 'register';
  fullName: string;
  username?: string;
  phoneNumber?: string;
  email: string;
  password: string;
  educationLevel?: EducationLevel;
  major?: string;
}

export interface AuthForgotPasswordRequest {
  action: 'forgot';
  email: string;
}

export interface AuthSuccessResponse {
  authenticated: true;
  mfaRequired?: false;
  aal?: 'aal1' | 'aal2';
  mfaEnabled?: boolean;
  user: UserProfileRecord;
  appliedRegulation: ExamRegulationRecord;
  isNewUser?: boolean;
}

export interface AuthMfaChallengeResponse {
  authenticated: false;
  mfaRequired: true;
  mfaFactorId: string;
  pendingEmail: string;
  aal: 'aal1';
}

export type AuthLoginOutcome = AuthSuccessResponse | AuthMfaChallengeResponse;

export interface AuthMfaEnrollResponse {
  factorId: string;
  qrCode: string;
  secret: string;
  uri: string;
  friendlyName: string;
}

export interface AuthOAuthUrlResponse {
  enabled: boolean;
  url?: string;
  message?: string;
}

// ============================================================================
// EPIC 1: REGULASI & PROFIL PELAMAR
// ============================================================================

export interface RegulationsResponse {
  fiscalYear: number;
  regulations: ExamRegulationRecord[];
}

export interface UpdateProfileTrackRequest {
  userId?: string;
  selectedTrack: ApplicantTrack;
  educationLevel?: EducationLevel;
  major?: string;
}

export interface UpdateProfileTrackResponse {
  userId: string;
  selectedTrack: ApplicantTrack;
  appliedRegulation: ExamRegulationRecord;
  onboardingCompleted: boolean;
}

// ============================================================================
// EPIC 3: SIMULASI TRYOUT CAT SKD
// ============================================================================

export interface SanitizedQuestionOption {
  key: OptionKey;
  text: string;
  imageUrl?: string | null;
}

/**
 * Kontrak Anti-Cheat: tidak pernah menyertakan `isCorrect`, `scoreWeight`,
 * atau `explanationMarkdown` saat ujian masih berlangsung.
 */
export interface SanitizedQuestion {
  id: string;
  questionNumber: number;
  category: TestCategory;
  topicSlug: string;
  topicName: string;
  subTopicTag: string;
  questionText: string;
  imageUrl?: string | null;
  options: SanitizedQuestionOption[];
}

export interface StartExamRequest {
  packageId: string;
  userId?: string;
  consumeQuota?: boolean;
}

export interface StartExamResponse {
  attemptId: string;
  packageId: string;
  packageTitle: string;
  mode: TryoutMode;
  status: AttemptStatus;
  appliedTrack: ApplicantTrack;
  durationMinutes: number;
  startedAt: string;
  serverEndTime: string;
  serverNow: string;
  resumed: boolean;
  regulation: {
    label: string;
    pgTwk: number | null;
    pgTiu: number | null;
    pgTkp: number | null;
    pgTotalMin: number | null;
  };
  questions: SanitizedQuestion[];
  savedAnswers: DraftAnswer[];
}

export interface SyncAnswerRequest {
  attemptId: string;
  questionId: string;
  questionNumber?: number;
  option: OptionKey | null;
  isDoubtful: boolean;
  timeSpentSec: number;
}

export interface SyncAnswerResponse {
  attemptId: string;
  questionId: string;
  syncedAt: string;
  serverRemainingSec: number;
  storageBackend: 'redis' | 'database' | 'memory';
}

export interface SubmitExamRequest {
  attemptId: string;
  packageId?: string;
  appliedTrack?: ApplicantTrack;
  startedAt?: string;
  serverEndTime?: string;
  durationMinutes?: number;
  fallbackAnswers?: Array<{
    questionId: string;
    option: OptionKey | null;
    isDoubtful: boolean;
    timeSpentSec: number;
  }>;
}

export interface SubmitExamResponse {
  attemptId: string;
  status: AttemptStatus;
  submittedAt: string;
  appliedTrack: ApplicantTrack;
  scoreTwk: number;
  scoreTiu: number;
  scoreTkp: number;
  totalScore: number;
  maxScores: {
    twk: 150;
    tiu: 175;
    tkp: 225;
    total: 550;
  };
  passingGradeCheck: {
    pgTwk: number | null;
    pgTiu: number | null;
    pgTkp: number | null;
    pgTotalMin: number | null;
    isPassedTwk: boolean;
    isPassedTiu: boolean;
    isPassedTkp: boolean;
    isPassedTotal: boolean;
    isPassedPg: boolean;
  };
  answeredCount: number;
  totalQuestions: number;
  totalTimeSpentSec: number;
}

// ============================================================================
// EPIC 4: SMART ANALYTICS DASHBOARD
// ============================================================================

export type AnswerReviewFilter = 'ALL' | 'WRONG' | 'UNANSWERED' | 'TKP_BELOW_5';

export interface TopicBreakdownItem {
  topicId: string;
  topicSlug: string;
  topicName: string;
  category: TestCategory;
  questionCount: number;
  obtainedScore: number;
  maxScore: number;
  accuracyPercent: number;
  status: MasteryStatus;
  recommendedMaterialPath: string;
}

export interface SubtestTimeStat {
  category: TestCategory;
  questionCount: number;
  totalTimeSpentSec: number;
  averageSecPerQuestion: number;
  idealSecPerQuestion: number;
  deltaFromIdealSec: number;
}

export interface SlowestQuestionStat {
  questionId: string;
  questionNumber: number;
  category: TestCategory;
  topicName: string;
  timeSpentSec: number;
  awardedScore: number;
}

export interface Formation3xSkbSimulation {
  formationId: string;
  isPrimary: boolean;
  institutionName: string;
  positionName: string;
  quota: number;
  skbSlotCapacity: number; // 3 * quota
  estimatedRank: number;
  totalApplicantsPool: number;
  estimatedSkbCutoffScore: number;
  scoreDeltaFromCutoff: number;
  passesPassingGrade: boolean;
  within3xSkbQuota: boolean;
  verdictLabel: string;
}

export interface AnswerReviewOptionItem {
  key: OptionKey;
  text: string;
  imageUrl?: string | null;
  isCorrect: boolean;
  scoreWeight: number;
  rationale: string | null;
}

export interface AnswerReviewItem {
  questionId: string;
  questionNumber: number;
  category: TestCategory;
  topicSlug: string;
  topicName: string;
  subTopicTag: string;
  questionText: string;
  imageUrl?: string | null;
  selectedOption: OptionKey | null;
  isDoubtful: boolean;
  timeSpentSec: number;
  awardedScore: number;
  maxQuestionScore: number;
  isCorrect: boolean | null;
  explanationMarkdown: string;
  /** Untuk TKP diurutkan bobot 5 -> 1; untuk TWK/TIU diurutkan A -> E */
  options: AnswerReviewOptionItem[];
}

export interface AnalyticsResponse {
  attempt: {
    id: string;
    packageId: string;
    packageTitle: string;
    mode: TryoutMode;
    appliedTrack: ApplicantTrack;
    submittedAt: string;
    scoreTwk: number;
    scoreTiu: number;
    scoreTkp: number;
    totalScore: number;
    isPassedTwk: boolean;
    isPassedTiu: boolean;
    isPassedTkp: boolean;
    isPassedPg: boolean;
  };
  topicBreakdown: TopicBreakdownItem[];
  timeStats: {
    idealSecPerQuestion: number;
    overallAvgSecPerQuestion: number;
    totalTimeSpentSec: number;
    bySubtest: SubtestTimeStat[];
    slowestQuestions: SlowestQuestionStat[];
  };
  ranking3x: Formation3xSkbSimulation[];
  answers: AnswerReviewItem[];
  reviewLocked?: boolean;
}

// ============================================================================
// EPIC 6: SISTEM KUOTA PAKET, ALL-ACCESS & TRANSAKSI PEMBAYARAN
// ============================================================================

export interface BillingCatalogPackage {
  code: PackageBillingCode;
  tierId: 'satuan-1' | 'bundling-3' | 'bundling-6' | 'bundling-12' | 'all-access';
  name: string;
  shortLabel: string;
  amount: number;
  priceDisplay: string;
  quotaGranted: number;
  drillingQuotaGranted: number;
  grantUnlimitedDrilling: boolean;
  grantAllAccess: boolean;
  drillingLabel: string;
  packageCountLabel: string;
  description: string;
  targetPath: string;
}

export interface EntitlementsResponse {
  entitlement: UserEntitlementRecord;
  catalog: BillingCatalogPackage[];
  transactions: TransactionRecord[];
}

export interface CreateTransactionRequest {
  packageCode: PackageBillingCode;
  paymentMethod?: 'qris_static_sim' | 'manual_qris_wa';
  targetPackageId?: string;
  userId?: string;
}

export interface CreateTransactionResponse {
  transaction: TransactionRecord;
  qrisPayload: string;
  staticQrisPayload?: string;
  merchantName?: string;
  merchantNmid?: string;
  qrCodeDataUrl: string;
  confirmSignature?: string;
  simulatedGateway: boolean;
  message: string;
}

export interface PaymentWebhookRequest {
  orderId: string;
  status: 'paid' | 'failed' | 'expired';
  signature?: string;
  paymentMethod?: string;
  externalReference?: string;
}

export interface PaymentWebhookResponse {
  transaction: TransactionRecord;
  entitlement: UserEntitlementRecord;
  newlyPaid: boolean;
}

export interface UnlockPackageRequest {
  packageId: string;
  userId?: string;
}

export interface UnlockPackageResponse {
  unlocked: boolean;
  consumedQuota: boolean;
  packageId: string;
  entitlement: UserEntitlementRecord;
}

// ============================================================================
// EPIC 5: DIREKTORI & PIN FORMASI CPNS 2026
// ============================================================================

export interface FormationsQueryParams {
  edu?: EducationLevel;
  major?: string;
  institution?: string;
  institutionType?: InstitutionType;
  type?: FormationNeedType;
  province?: string;
  salaryMin?: number;
  salaryMax?: number;
  sortBy?: 'tightening_desc' | 'tightening_asc' | 'quota_desc' | 'salary_desc';
  page?: number;
  limit?: number;
}

export interface FormationsResponse {
  items: FormationRecord[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface PinFormationRequest {
  userId?: string;
  formationId: string;
  isPrimary?: boolean;
}

export interface PinFormationResponse {
  pinned: Array<{
    slotOrder: 1 | 2 | 3;
    isPrimary: boolean;
    formation: FormationRecord;
  }>;
}
