import type {
  AnswerReviewItem,
  SanitizedQuestion,
  TopicBreakdownItem,
} from './api.js';
import type {
  DraftAnswer,
  LearningTopicRecord,
  OptionKey,
  TestCategory,
} from './domain.js';

export type DrillingTimingMode = 'TOTAL' | 'PER_QUESTION';
export type DrillingDurationMinutes = 10 | 20 | 30 | 40;
export type DrillingSessionStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'ABANDONED';

export interface DrillingCategoryMeta {
  category: TestCategory;
  title: string;
  subtitle: string;
  scoringRule: string;
  passingGradeMin: number | null;
  questionCount: number;
  topics: LearningTopicRecord[];
}

export interface ActiveDrillingSession {
  sessionId: string;
  title: string;
  categories: TestCategory[];
  selectedTopicSlugs: string[];
  timingMode: DrillingTimingMode;
  durationMinutes: number;
  perQuestionSeconds: number;
  status?: DrillingSessionStatus;
  isPreview?: boolean;
  startedAt: string;
  serverEndTime: string;
  serverNow: string;
  currentIndex: number;
  questions: SanitizedQuestion[];
  savedAnswers: DraftAnswer[];
}

export interface DrillingCategorySummary {
  category: TestCategory;
  questionCount: number;
  answeredCount: number;
  obtainedScore: number;
  maxScore: number;
  accuracyPercent: number;
}

export interface DrillingResult {
  sessionId: string;
  title: string;
  status: 'SUBMITTED' | 'ABANDONED';
  categories: TestCategory[];
  selectedTopicSlugs: string[];
  timingMode: DrillingTimingMode;
  durationMinutes: number;
  perQuestionSeconds: number;
  startedAt: string;
  submittedAt: string;
  totalQuestions: number;
  answeredCount: number;
  maxPointCount: number;
  obtainedScore: number;
  maxScore: number;
  accuracyPercent: number;
  totalTimeSpentSec: number;
  avgSecPerQuestion: number;
  idealSecPerQuestion: number;
  categorySummaries?: DrillingCategorySummary[];
  topicBreakdown: TopicBreakdownItem[];
  answers: AnswerReviewItem[];
}

export interface DrillingHistoryItem {
  sessionId: string;
  title: string;
  categories: TestCategory[];
  selectedTopicSlugs: string[];
  timingMode: DrillingTimingMode;
  durationMinutes: number;
  perQuestionSeconds: number;
  status: DrillingSessionStatus;
  startedAt: string;
  submittedAt: string | null;
  totalQuestions: number;
  answeredCount: number;
  obtainedScore: number;
  maxScore: number;
  accuracyPercent: number;
  avgSecPerQuestion: number;
}

export interface DrillingSessionQuestionRef {
  questionNumber: number;
  questionId: string;
}

export interface DrillingGradedSummary {
  submittedAt: string;
  totalQuestions: number;
  answeredCount: number;
  maxPointCount: number;
  obtainedScore: number;
  maxScore: number;
  accuracyPercent: number;
  totalTimeSpentSec: number;
  avgSecPerQuestion: number;
  idealSecPerQuestion: number;
  categorySummaries: DrillingCategorySummary[];
  topicBreakdown: TopicBreakdownItem[];
}

export interface StoredDrillingSession {
  id: string;
  userId: string;
  title: string;
  categories: TestCategory[];
  selectedTopicSlugs: string[];
  timingMode: DrillingTimingMode;
  durationMinutes: number;
  perQuestionSeconds: number;
  status: DrillingSessionStatus;
  currentIndex: number;
  questionRefs: DrillingSessionQuestionRef[];
  drafts: Record<string, DraftAnswer>;
  gradedSummary: DrillingGradedSummary | null;
  startedAt: string;
  serverEndTime: string;
  submittedAt: string | null;
}

export interface StartDrillingConfig {
  selectedTopicSlugs: string[];
  questionCount: number;
  timingMode: DrillingTimingMode;
  durationMinutes: DrillingDurationMinutes;
  perQuestionSeconds: number;
  shuffle: boolean;
}

export interface DrillingSyncDraftInput {
  sessionId: string;
  questionId: string;
  questionNumber: number;
  option: OptionKey | null;
  isDoubtful: boolean;
  timeSpentSec: number;
  currentIndex?: number;
}

export interface DrillingSubmitFallbackAnswer {
  questionId: string;
  questionNumber: number;
  option: OptionKey | null;
  isDoubtful: boolean;
  timeSpentSec: number;
}

export interface DrillingCurriculumMetaResponse {
  categories: DrillingCategoryMeta[];
  topicCounts: Record<string, number>;
  totalQuestions: number;
}
