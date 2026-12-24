import type {
  AnalyticsResponse,
  AnswerReviewFilter,
  AnswerReviewItem,
  Formation3xSkbSimulation,
  SlowestQuestionStat,
  SubtestTimeStat,
  TopicBreakdownItem,
} from '../../src/types/api.js';
import type {
  DraftAnswer,
  ExamAttemptRecord,
  ExamPackageRecord,
  ExamRegulationRecord,
  FormationRecord,
  GradedAnswerRecord,
  MasteryStatus,
  PinnedFormationRecord,
  QuestionRecord,
  TestCategory,
} from '../../src/types/domain.js';
import type { SeedRankingSnapshot } from '../../src/data/seed-data.js';

export const IDEAL_SEC_PER_QUESTION = 54.5;
export const NETWORK_GRACE_MS = 5_000;

export interface GradingSummary {
  scoreTwk: number;
  scoreTiu: number;
  scoreTkp: number;
  totalScore: number;
  answeredCount: number;
  totalTimeSpentSec: number;
  gradedAnswers: GradedAnswerRecord[];
}

export interface PassingGradeResult {
  isPassedTwk: boolean;
  isPassedTiu: boolean;
  isPassedTkp: boolean;
  isPassedTotal: boolean;
  isPassedPg: boolean;
}

/**
 * Menghitung skor resmi SKD di sisi server:
 * - TWK & TIU: Benar = +5, Salah/Kosong = 0
 * - TKP: Bobot bertingkat 1..5, Kosong = 0
 */
export function gradeExamAnswers(
  orderedQuestions: Array<{ questionNumber: number; question: QuestionRecord }>,
  drafts: DraftAnswer[]
): GradingSummary {
  const draftByQuestionId = new Map<string, DraftAnswer>();
  for (const d of drafts) {
    draftByQuestionId.set(d.questionId, d);
  }

  let scoreTwk = 0;
  let scoreTiu = 0;
  let scoreTkp = 0;
  let answeredCount = 0;
  let totalTimeSpentSec = 0;

  const gradedAnswers: GradedAnswerRecord[] = [];

  for (const { questionNumber, question } of orderedQuestions) {
    const draft = draftByQuestionId.get(question.id);
    const selectedOption = draft?.option ?? null;
    const isDoubtful = draft?.isDoubtful ?? false;
    const timeSpentSec = Math.max(0, Math.round(draft?.timeSpentSec ?? 0));
    totalTimeSpentSec += timeSpentSec;

    let awardedScore = 0;
    let isCorrect: boolean | null = null;

    if (selectedOption !== null) {
      answeredCount++;
      const matchedOpt = question.options.find(
        (opt) => opt.optionKey === selectedOption
      );
      if (matchedOpt) {
        if (question.category === 'TKP') {
          awardedScore = matchedOpt.scoreWeight;
          isCorrect = null;
          scoreTkp += awardedScore;
        } else {
          isCorrect = matchedOpt.isCorrect;
          awardedScore = matchedOpt.isCorrect ? 5 : 0;
          if (question.category === 'TWK') scoreTwk += awardedScore;
          if (question.category === 'TIU') scoreTiu += awardedScore;
        }
      }
    } else if (question.category !== 'TKP') {
      isCorrect = false;
    }

    gradedAnswers.push({
      questionId: question.id,
      questionNumber,
      selectedOption,
      isDoubtful,
      timeSpentSec,
      awardedScore,
      isCorrect,
    });
  }

  return {
    scoreTwk,
    scoreTiu,
    scoreTkp,
    totalScore: scoreTwk + scoreTiu + scoreTkp,
    answeredCount,
    totalTimeSpentSec,
    gradedAnswers,
  };
}

/**
 * Validasi ambang batas kelulusan per subtes & total berdasarkan konfigurasi `exam_regulations`.
 * Nilai null pada suatu subtes berarti regulasi jalur khusus tersebut tidak memberlakukan
 * ambang batas minimal subtes tersebut (mis. Cum Laude / Diaspora hanya TIU & Total).
 */
export function evaluatePassingGrade(
  scores: { scoreTwk: number; scoreTiu: number; scoreTkp: number; totalScore: number },
  regulation: ExamRegulationRecord
): PassingGradeResult {
  const isPassedTwk =
    regulation.pgTwk === null ? true : scores.scoreTwk >= regulation.pgTwk;
  const isPassedTiu =
    regulation.pgTiu === null ? true : scores.scoreTiu >= regulation.pgTiu;
  const isPassedTkp =
    regulation.pgTkp === null ? true : scores.scoreTkp >= regulation.pgTkp;
  const isPassedTotal =
    regulation.pgTotalMin === null ? true : scores.totalScore >= regulation.pgTotalMin;

  return {
    isPassedTwk,
    isPassedTiu,
    isPassedTkp,
    isPassedTotal,
    isPassedPg: isPassedTwk && isPassedTiu && isPassedTkp && isPassedTotal,
  };
}

export function classifyMastery(accuracyPercent: number): MasteryStatus {
  if (accuracyPercent >= 80) return 'OPTIMAL';
  if (accuracyPercent >= 60) return 'PERLU_LATIHAN';
  return 'PRIORITAS_BELAJAR';
}

export function filterReviewAnswers(
  answers: AnswerReviewItem[],
  filter: AnswerReviewFilter
): AnswerReviewItem[] {
  switch (filter) {
    case 'WRONG':
      return answers.filter(
        (a) =>
          a.selectedOption !== null &&
          ((a.category !== 'TKP' && a.awardedScore === 0) ||
            (a.category === 'TKP' && a.awardedScore < 5))
      );
    case 'UNANSWERED':
      return answers.filter((a) => a.selectedOption === null);
    case 'TKP_BELOW_5':
      return answers.filter((a) => a.category === 'TKP' && a.awardedScore < 5);
    case 'ALL':
    default:
      return answers;
  }
}

export function simulate3xSkbRanking(
  userTotalScore: number,
  passesPassingGrade: boolean,
  pinnedFormations: Array<{ pin: PinnedFormationRecord; formation: FormationRecord }>,
  snapshots: SeedRankingSnapshot[]
): Formation3xSkbSimulation[] {
  return pinnedFormations
    .slice()
    .sort((a, b) => a.pin.slotOrder - b.pin.slotOrder)
    .map(({ pin, formation }) => {
      const skbSlotCapacity = formation.quota * 3;
      const snap = snapshots.find((s) => s.formationId === formation.id);

      const poolScores = snap?.sampleCompetitorScores ?? [
        445, 432, 420, 410, 401, 392, 384, 376, 368, 355, 342, 330,
      ];
      const higherCount = poolScores.filter((s) => s > userTotalScore).length;

      // Skala estimasi peringkat ke populasi pelamar formasi / sampel tryout
      const poolSize = snap?.participantCount ?? Math.max(formation.estimatedApplicants, 30);
      const scaleFactor = poolSize / Math.max(poolScores.length, 1);
      const estimatedRank = Math.max(1, Math.round(higherCount * scaleFactor) + 1);
      const estimatedSkbCutoffScore = snap?.skbCutoffScore ?? 395;
      const within3xSkbQuota = passesPassingGrade && estimatedRank <= skbSlotCapacity;

      let verdictLabel = 'Perlu Peningkatan Skor';
      if (!passesPassingGrade) {
        verdictLabel = 'Belum Memenuhi Passing Grade';
      } else if (within3xSkbQuota) {
        verdictLabel = 'Berpeluang Lolos 3x Kuota SKB';
      } else {
        verdictLabel = 'Lulus PG, di Luar Batas 3x Kuota SKB';
      }

      return {
        formationId: formation.id,
        isPrimary: pin.isPrimary,
        institutionName: formation.institutionName,
        positionName: formation.positionName,
        quota: formation.quota,
        skbSlotCapacity,
        estimatedRank,
        totalApplicantsPool: poolSize,
        estimatedSkbCutoffScore,
        scoreDeltaFromCutoff: userTotalScore - estimatedSkbCutoffScore,
        passesPassingGrade,
        within3xSkbQuota,
        verdictLabel,
      };
    });
}

export function buildAnswerReviewAndTopics(
  answers: GradedAnswerRecord[],
  questionsById: Map<string, QuestionRecord>
): {
  topicBreakdown: TopicBreakdownItem[];
  allReviewItems: AnswerReviewItem[];
  bySubtest: SubtestTimeStat[];
  slowestQuestions: SlowestQuestionStat[];
} {
  const topicAgg = new Map<
    string,
    {
      topicId: string;
      topicSlug: string;
      topicName: string;
      category: TestCategory;
      questionCount: number;
      obtainedScore: number;
      maxScore: number;
    }
  >();

  const subtestAgg = new Map<
    TestCategory,
    { questionCount: number; totalTimeSpentSec: number }
  >([
    ['TWK', { questionCount: 0, totalTimeSpentSec: 0 }],
    ['TIU', { questionCount: 0, totalTimeSpentSec: 0 }],
    ['TKP', { questionCount: 0, totalTimeSpentSec: 0 }],
  ]);

  const slowestCandidates: SlowestQuestionStat[] = [];
  const allReviewItems: AnswerReviewItem[] = [];

  for (const ans of answers.slice().sort((a, b) => a.questionNumber - b.questionNumber)) {
    const q = questionsById.get(ans.questionId);
    if (!q) continue;

    const maxQuestionScore = 5;
    const prevTopic = topicAgg.get(q.topicId) ?? {
      topicId: q.topicId,
      topicSlug: q.topicSlug,
      topicName: q.topicName,
      category: q.category,
      questionCount: 0,
      obtainedScore: 0,
      maxScore: 0,
    };
    prevTopic.questionCount += 1;
    prevTopic.obtainedScore += ans.awardedScore;
    prevTopic.maxScore += maxQuestionScore;
    topicAgg.set(q.topicId, prevTopic);

    const sub = subtestAgg.get(q.category)!;
    sub.questionCount += 1;
    sub.totalTimeSpentSec += ans.timeSpentSec;

    slowestCandidates.push({
      questionId: q.id,
      questionNumber: ans.questionNumber,
      category: q.category,
      topicName: q.topicName,
      timeSpentSec: ans.timeSpentSec,
      awardedScore: ans.awardedScore,
    });

    const formattedOptions = q.options
      .slice()
      .sort((a, b) =>
        q.category === 'TKP'
          ? b.scoreWeight - a.scoreWeight
          : a.optionKey.localeCompare(b.optionKey)
      )
      .map((opt) => ({
        key: opt.optionKey,
        text: opt.optionText,
        imageUrl: opt.imageUrl ?? null,
        isCorrect: opt.isCorrect,
        scoreWeight: opt.scoreWeight,
        rationale: opt.rationale ?? null,
      }));

    allReviewItems.push({
      questionId: q.id,
      questionNumber: ans.questionNumber,
      category: q.category,
      topicSlug: q.topicSlug,
      topicName: q.topicName,
      subTopicTag: q.subTopicTag,
      questionText: q.questionText,
      imageUrl: q.imageUrl ?? null,
      selectedOption: ans.selectedOption,
      isDoubtful: ans.isDoubtful,
      timeSpentSec: ans.timeSpentSec,
      awardedScore: ans.awardedScore,
      maxQuestionScore,
      isCorrect: ans.isCorrect,
      explanationMarkdown: q.explanationMarkdown,
      options: formattedOptions,
    });
  }

  const topicBreakdown: TopicBreakdownItem[] = Array.from(topicAgg.values()).map((t) => {
    const accuracyPercent =
      t.maxScore > 0 ? Number(((t.obtainedScore / t.maxScore) * 100).toFixed(1)) : 0;
    return {
      topicId: t.topicId,
      topicSlug: t.topicSlug,
      topicName: t.topicName,
      category: t.category,
      questionCount: t.questionCount,
      obtainedScore: t.obtainedScore,
      maxScore: t.maxScore,
      accuracyPercent,
      status: classifyMastery(accuracyPercent),
      recommendedMaterialPath: `/materi/${t.topicSlug}`,
    };
  });

  const bySubtest: SubtestTimeStat[] = (['TWK', 'TIU', 'TKP'] as TestCategory[]).map(
    (category) => {
      const s = subtestAgg.get(category)!;
      const avg =
        s.questionCount > 0
          ? Number((s.totalTimeSpentSec / s.questionCount).toFixed(1))
          : 0;
      return {
        category,
        questionCount: s.questionCount,
        totalTimeSpentSec: s.totalTimeSpentSec,
        averageSecPerQuestion: avg,
        idealSecPerQuestion: IDEAL_SEC_PER_QUESTION,
        deltaFromIdealSec: Number((avg - IDEAL_SEC_PER_QUESTION).toFixed(1)),
      };
    }
  );

  const slowestQuestions = slowestCandidates
    .slice()
    .sort((a, b) => b.timeSpentSec - a.timeSpentSec)
    .slice(0, 5);

  return {
    topicBreakdown,
    allReviewItems,
    bySubtest,
    slowestQuestions,
  };
}

export function buildAnalyticsPayload(params: {
  attempt: ExamAttemptRecord;
  examPackage: ExamPackageRecord;
  answers: GradedAnswerRecord[];
  questionsById: Map<string, QuestionRecord>;
  pinnedFormations: Array<{ pin: PinnedFormationRecord; formation: FormationRecord }>;
  rankingSnapshots: SeedRankingSnapshot[];
  filter?: AnswerReviewFilter;
}): AnalyticsResponse {
  const {
    attempt,
    examPackage,
    answers,
    questionsById,
    pinnedFormations,
    rankingSnapshots,
    filter = 'ALL',
  } = params;

  const { topicBreakdown, allReviewItems, bySubtest, slowestQuestions } =
    buildAnswerReviewAndTopics(answers, questionsById);

  const totalQuestions = Math.max(answers.length, 1);

  return {
    attempt: {
      id: attempt.id,
      packageId: attempt.packageId,
      packageTitle: examPackage.title,
      mode: examPackage.mode,
      appliedTrack: attempt.appliedTrack,
      submittedAt: attempt.submittedAt ?? new Date().toISOString(),
      scoreTwk: attempt.scoreTwk,
      scoreTiu: attempt.scoreTiu,
      scoreTkp: attempt.scoreTkp,
      totalScore: attempt.totalScore,
      isPassedTwk: attempt.isPassedTwk,
      isPassedTiu: attempt.isPassedTiu,
      isPassedTkp: attempt.isPassedTkp,
      isPassedPg: attempt.isPassedPg,
    },
    topicBreakdown,
    timeStats: {
      idealSecPerQuestion: IDEAL_SEC_PER_QUESTION,
      overallAvgSecPerQuestion: Number(
        (attempt.totalTimeSpentSec / totalQuestions).toFixed(1)
      ),
      totalTimeSpentSec: attempt.totalTimeSpentSec,
      bySubtest,
      slowestQuestions,
    },
    ranking3x: simulate3xSkbRanking(
      attempt.totalScore,
      attempt.isPassedPg,
      pinnedFormations,
      rankingSnapshots
    ),
    answers: filterReviewAnswers(allReviewItems, filter),
  };
}
