import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { FormationsQueryParams } from '../../src/types/api.js';
import type {
  ApplicantTrack,
  EducationLevel,
  ExamAttemptRecord,
  ExamPackageRecord,
  ExamRegulationRecord,
  FormationRecord,
  GradedAnswerRecord,
  LearningMaterialRecord,
  LearningTopicRecord,
  OptionKey,
  PinnedFormationRecord,
  QuestionRecord,
  TestCategory,
  UserProfileRecord,
} from '../../src/types/domain.js';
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

export interface AppRepository {
  readonly mode: 'postgres' | 'local';
  getRegulations(fiscalYear?: number): Promise<ExamRegulationRecord[]>;
  getRegulationByTrack(
    track: ApplicantTrack,
    fiscalYear?: number
  ): Promise<ExamRegulationRecord | null>;
  getUserById(userId: string): Promise<UserProfileRecord | null>;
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
  getPackageWithQuestions(packageId: string): Promise<{
    examPackage: ExamPackageRecord;
    questions: Array<{ questionNumber: number; question: QuestionRecord }>;
  } | null>;
  findActiveAttempt(userId: string, packageId: string): Promise<ExamAttemptRecord | null>;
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
}

function applyFormationFilterAndSort(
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
  private readonly regulations = [...SEED_REGULATIONS];
  private readonly topics = [...SEED_TOPICS];
  private readonly materials = [...SEED_MATERIALS];
  private readonly questionsById = new Map<string, QuestionRecord>();
  private readonly packagesById = new Map<string, ExamPackageRecord>();
  private readonly attempts = new Map<string, ExamAttemptRecord>();
  private readonly attemptAnswers = new Map<string, GradedAnswerRecord[]>();
  private readonly formations = new Map<string, FormationRecord>();
  private readonly pinnedByUser = new Map<string, PinnedFormationRecord[]>();

  constructor() {
    for (const u of SEED_USERS) this.users.set(u.id, { ...u });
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

      for (const ans of input.gradedAnswers) {
        await tx.attemptAnswer.upsert({
          where: {
            attemptId_questionId: {
              attemptId: input.attemptId,
              questionId: ans.questionId,
            },
          },
          update: {
            questionNumber: ans.questionNumber,
            selectedOption: ans.selectedOption,
            isDoubtful: ans.isDoubtful,
            timeSpentSec: ans.timeSpentSec,
            awardedScore: ans.awardedScore,
            isCorrect: ans.isCorrect,
            lastSyncedAt: new Date(input.submittedAt),
          },
          create: {
            attemptId: input.attemptId,
            questionId: ans.questionId,
            questionNumber: ans.questionNumber,
            selectedOption: ans.selectedOption,
            isDoubtful: ans.isDoubtful,
            timeSpentSec: ans.timeSpentSec,
            awardedScore: ans.awardedScore,
            isCorrect: ans.isCorrect,
            lastSyncedAt: new Date(input.submittedAt),
          },
        });
      }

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
      sampleCompetitorScores: [],
    }));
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
}

let singletonRepo: AppRepository | null = null;
let prismaGlobal: PrismaClient | undefined;

export async function getRepository(): Promise<AppRepository> {
  if (singletonRepo) return singletonRepo;

  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());
  const forceLocal = process.env.LOCAL_FALLBACK === 'true';

  if (!hasDatabaseUrl || forceLocal) {
    singletonRepo = new LocalSeedRepository();
    return singletonRepo;
  }

  const { PrismaClient: PrismaCtor } = await import('@prisma/client');
  prismaGlobal ??= new PrismaCtor();
  singletonRepo = new PrismaAppRepository(prismaGlobal);
  return singletonRepo;
}

export function resetRepositoryForTests(repo?: AppRepository): void {
  singletonRepo = repo ?? new LocalSeedRepository();
}
