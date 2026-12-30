export type ApplicantTrack =
  | 'UMUM'
  | 'CUM_LAUDE'
  | 'DIASPORA'
  | 'DISABILITY_GENERAL'
  | 'DISABILITY_NETRA'
  | 'PUTRA_PAPUA_DAERAH_TERTINGGAL';

export type TestCategory = 'TWK' | 'TIU' | 'TKP';

export type OptionKey = 'A' | 'B' | 'C' | 'D' | 'E';

export type TryoutMode = 'MANDIRI' | 'AKBAR';

export type BundleSeriesId = 'BUNDLING_3' | 'BUNDLING_6' | 'BUNDLING_12';

export type PackageBillingCode =
  | 'SATUAN_1'
  | 'BUNDLING_3'
  | 'BUNDLING_6'
  | 'BUNDLING_12'
  | 'ALL_ACCESS';

export type TransactionStatus = 'pending' | 'paid' | 'expired' | 'failed';

export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';

export type EducationLevel = 'SMA_SMK' | 'D3' | 'D4_S1' | 'S2';

export type InstitutionType =
  | 'KEMENTERIAN'
  | 'LEMBAGA'
  | 'PEMDA_PROV'
  | 'PEMDA_KAB_KOTA';

export type FormationNeedType =
  | 'UMUM'
  | 'CUMLAUDE'
  | 'DIASPORA'
  | 'DISABILITAS'
  | 'PUTRA_PAPUA';

export type MasteryStatus = 'OPTIMAL' | 'PERLU_LATIHAN' | 'PRIORITAS_BELAJAR';

export interface ExamRegulationRecord {
  id: string;
  fiscalYear: number;
  track: ApplicantTrack;
  label: string;
  description: string;
  durationMinutes: number;
  totalQuestions: number;
  pgTwk: number | null;
  pgTiu: number | null;
  pgTkp: number | null;
  pgTotalMin: number | null;
  isActive: boolean;
}

export interface LearningTopicRecord {
  id: string;
  category: TestCategory;
  slug: string;
  name: string;
  parentGroup: string;
  description: string;
  sortOrder: number;
  is2026Priority: boolean;
}

export interface LearningMaterialRecord {
  id: string;
  topicId: string;
  topicSlug: string;
  category: TestCategory;
  slug: string;
  title: string;
  summary: string;
  contentMarkdown: string;
  cheatsheetMarkdown: string;
  estimatedReadMinutes: number;
  sortOrder: number;
  isPublished: boolean;
  isLocked?: boolean;
}

export interface QuestionOptionRecord {
  optionKey: OptionKey;
  optionText: string;
  imageUrl?: string | null;
  isCorrect: boolean;
  scoreWeight: number;
  rationale?: string | null;
}

export interface QuestionRecord {
  id: string;
  topicId: string;
  topicSlug: string;
  topicName: string;
  category: TestCategory;
  subTopicTag: string;
  difficulty: 1 | 2 | 3;
  questionText: string;
  imageUrl?: string | null;
  explanationMarkdown: string;
  isMiniQuizOnly: boolean;
  options: QuestionOptionRecord[];
}

export interface ExamPackageRecord {
  id: string;
  code: string;
  title: string;
  description: string;
  mode: TryoutMode;
  bundleId?: BundleSeriesId | null;
  partNumber?: number | null;
  packageNumber?: number | null;
  isFree?: boolean;
  totalQuestions: number;
  twkCount: number;
  tiuCount: number;
  tkpCount: number;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  isPublished: boolean;
  questionRefs: Array<{
    questionNumber: number;
    questionId: string;
  }>;
}

export interface UserEntitlementRecord {
  userId: string;
  hasAllAccess: boolean;
  tryoutQuota: number;
  drillingQuota: number;
  hasUnlimitedDrilling: boolean;
  unlockedPackageIds: string[];
  updatedAt?: string;
}

export interface TransactionRecord {
  id: string;
  orderId: string;
  userId: string;
  packageCode: PackageBillingCode;
  quotaGranted: number;
  drillingQuotaGranted: number;
  grantUnlimitedDrilling: boolean;
  grantAllAccess: boolean;
  amount: number;
  status: TransactionStatus;
  paymentMethod: string;
  paymentPayload?: Record<string, unknown>;
  paidAt: string | null;
  createdAt: string;
}

export interface FormationRecord {
  id: string;
  fiscalYear: number;
  institutionCode: string;
  institutionName: string;
  institutionType: InstitutionType;
  workUnit: string;
  positionName: string;
  educationLevel: EducationLevel;
  majors: string[];
  needType: FormationNeedType;
  placementLocation: string;
  province: string;
  quota: number;
  estimatedApplicants: number;
  tighteningRatio: number;
  salaryMin: number;
  salaryMax: number;
  jobDescription: string;
  specialRequirements: string[];
  maxAgeYears: number | null;
  requiresStr: boolean;
  englishCertMin: string | null;
  isActive: boolean;
}

export interface DraftAnswer {
  questionId: string;
  questionNumber: number;
  option: OptionKey | null;
  isDoubtful: boolean;
  timeSpentSec: number;
  updatedAt: string;
}

export interface ExamAttemptRecord {
  id: string;
  userId: string;
  packageId: string;
  regulationId: string;
  appliedTrack: ApplicantTrack;
  status: AttemptStatus;
  durationMinutes: number;
  startedAt: string;
  serverEndTime: string;
  submittedAt: string | null;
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
}

export interface GradedAnswerRecord {
  questionId: string;
  questionNumber: number;
  selectedOption: OptionKey | null;
  isDoubtful: boolean;
  timeSpentSec: number;
  awardedScore: number;
  isCorrect: boolean | null;
}

export interface PinnedFormationRecord {
  id: string;
  userId: string;
  formationId: string;
  isPrimary: boolean;
  slotOrder: 1 | 2 | 3;
  createdAt: string;
}

export interface UserProfileRecord {
  id: string;
  email: string;
  fullName: string;
  username?: string | null;
  phoneNumber?: string | null;
  selectedTrack: ApplicantTrack;
  educationLevel: EducationLevel | null;
  major: string | null;
  onboardingCompleted: boolean;
}
