import { PrismaClient } from '@prisma/client';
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
} from '../src/data/seed-data.js';

const prisma = new PrismaClient();

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function main(): Promise<void> {
  console.log('[seed] Seeding exam regulations...');
  for (const reg of SEED_REGULATIONS) {
    await prisma.examRegulation.upsert({
      where: { fiscalYear_track: { fiscalYear: reg.fiscalYear, track: reg.track } },
      update: {
        label: reg.label,
        description: reg.description,
        durationMinutes: reg.durationMinutes,
        totalQuestions: reg.totalQuestions,
        pgTwk: reg.pgTwk,
        pgTiu: reg.pgTiu,
        pgTkp: reg.pgTkp,
        pgTotalMin: reg.pgTotalMin,
        isActive: reg.isActive,
      },
      create: {
        id: reg.id,
        fiscalYear: reg.fiscalYear,
        track: reg.track,
        label: reg.label,
        description: reg.description,
        durationMinutes: reg.durationMinutes,
        totalQuestions: reg.totalQuestions,
        pgTwk: reg.pgTwk,
        pgTiu: reg.pgTiu,
        pgTkp: reg.pgTkp,
        pgTotalMin: reg.pgTotalMin,
        isActive: reg.isActive,
      },
    });
  }

  console.log('[seed] Seeding demo user...');
  for (const user of SEED_USERS) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {
        fullName: user.fullName,
        selectedTrack: user.selectedTrack,
        educationLevel: user.educationLevel,
        major: user.major,
        onboardingCompleted: user.onboardingCompleted,
      },
      create: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        selectedTrack: user.selectedTrack,
        educationLevel: user.educationLevel,
        major: user.major,
        onboardingCompleted: user.onboardingCompleted,
      },
    });
  }

  console.log(`[seed] Seeding ${SEED_TOPICS.length} learning topics...`);
  for (const topic of SEED_TOPICS) {
    await prisma.learningTopic.upsert({
      where: { slug: topic.slug },
      update: {
        category: topic.category,
        name: topic.name,
        parentGroup: topic.parentGroup,
        description: topic.description,
        sortOrder: topic.sortOrder,
        is2026Priority: topic.is2026Priority,
      },
      create: {
        id: topic.id,
        category: topic.category,
        slug: topic.slug,
        name: topic.name,
        parentGroup: topic.parentGroup,
        description: topic.description,
        sortOrder: topic.sortOrder,
        is2026Priority: topic.is2026Priority,
      },
    });
  }

  console.log(`[seed] Seeding ${SEED_MATERIALS.length} learning materials...`);
  for (const mat of SEED_MATERIALS) {
    await prisma.learningMaterial.upsert({
      where: { slug: mat.slug },
      update: {
        topicId: mat.topicId,
        title: mat.title,
        summary: mat.summary,
        contentMarkdown: mat.contentMarkdown,
        cheatsheetMarkdown: mat.cheatsheetMarkdown,
        estimatedReadMinutes: mat.estimatedReadMinutes,
        sortOrder: mat.sortOrder,
        isPublished: mat.isPublished,
      },
      create: {
        id: mat.id,
        topicId: mat.topicId,
        slug: mat.slug,
        title: mat.title,
        summary: mat.summary,
        contentMarkdown: mat.contentMarkdown,
        cheatsheetMarkdown: mat.cheatsheetMarkdown,
        estimatedReadMinutes: mat.estimatedReadMinutes,
        sortOrder: mat.sortOrder,
        isPublished: mat.isPublished,
      },
    });
  }

  console.log(`[seed] Seeding ${SEED_FORMATIONS.length} formations & pinned defaults...`);
  for (const f of SEED_FORMATIONS) {
    await prisma.formation.upsert({
      where: { id: f.id },
      update: {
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
        tighteningRatio: f.tighteningRatio,
        salaryMin: f.salaryMin,
        salaryMax: f.salaryMax,
        jobDescription: f.jobDescription,
        specialRequirements: f.specialRequirements,
        maxAgeYears: f.maxAgeYears,
        requiresStr: f.requiresStr,
        englishCertMin: f.englishCertMin,
        isActive: f.isActive,
      },
      create: {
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
        tighteningRatio: f.tighteningRatio,
        salaryMin: f.salaryMin,
        salaryMax: f.salaryMax,
        jobDescription: f.jobDescription,
        specialRequirements: f.specialRequirements,
        maxAgeYears: f.maxAgeYears,
        requiresStr: f.requiresStr,
        englishCertMin: f.englishCertMin,
        isActive: f.isActive,
      },
    });
  }

  for (const pin of SEED_PINNED_FORMATIONS) {
    await prisma.userPinnedFormation.upsert({
      where: { userId_formationId: { userId: pin.userId, formationId: pin.formationId } },
      update: { isPrimary: pin.isPrimary, slotOrder: pin.slotOrder },
      create: {
        id: pin.id,
        userId: pin.userId,
        formationId: pin.formationId,
        isPrimary: pin.isPrimary,
        slotOrder: pin.slotOrder,
      },
    });
  }

  console.log(`[seed] Seeding ${ALL_SEED_QUESTIONS.length} questions in batches of 250...`);
  for (const batch of chunk(ALL_SEED_QUESTIONS, 250)) {
    await prisma.question.createMany({
      data: batch.map((q) => ({
        id: q.id,
        topicId: q.topicId,
        category: q.category,
        subTopicTag: q.subTopicTag,
        difficulty: q.difficulty,
        questionText: q.questionText,
        imageUrl: q.imageUrl,
        explanationMarkdown: q.explanationMarkdown,
        isMiniQuizOnly: q.isMiniQuizOnly,
        isActive: true,
      })),
      skipDuplicates: true,
    });

    const optionRows = batch.flatMap((q) =>
      q.options.map((opt) => ({
        questionId: q.id,
        optionKey: opt.optionKey,
        optionText: opt.optionText,
        imageUrl: opt.imageUrl ?? null,
        isCorrect: opt.isCorrect,
        scoreWeight: opt.scoreWeight,
        rationale: opt.rationale ?? null,
      }))
    );

    await prisma.questionOption.createMany({
      data: optionRows,
      skipDuplicates: true,
    });
  }

  console.log(`[seed] Seeding ${SEED_PACKAGES.length} exam packages...`);
  for (const pkg of SEED_PACKAGES) {
    const resolvedNumber = pkg.packageNumber ?? pkg.partNumber ?? 22;
    const resolvedFree = Boolean(pkg.isFree ?? pkg.partNumber === 1);
    await prisma.examPackage.upsert({
      where: { code: pkg.code },
      update: {
        title: pkg.title,
        description: pkg.description,
        mode: pkg.mode,
        bundleId: pkg.bundleId ?? null,
        partNumber: pkg.partNumber ?? null,
        packageNumber: resolvedNumber,
        isFree: resolvedFree,
        totalQuestions: pkg.totalQuestions,
        twkCount: pkg.twkCount,
        tiuCount: pkg.tiuCount,
        tkpCount: pkg.tkpCount,
        scheduledStartAt: pkg.scheduledStartAt ? new Date(pkg.scheduledStartAt) : null,
        scheduledEndAt: pkg.scheduledEndAt ? new Date(pkg.scheduledEndAt) : null,
        isPublished: pkg.isPublished,
      },
      create: {
        id: pkg.id,
        code: pkg.code,
        title: pkg.title,
        description: pkg.description,
        mode: pkg.mode,
        bundleId: pkg.bundleId ?? null,
        partNumber: pkg.partNumber ?? null,
        packageNumber: resolvedNumber,
        isFree: resolvedFree,
        totalQuestions: pkg.totalQuestions,
        twkCount: pkg.twkCount,
        tiuCount: pkg.tiuCount,
        tkpCount: pkg.tkpCount,
        scheduledStartAt: pkg.scheduledStartAt ? new Date(pkg.scheduledStartAt) : null,
        scheduledEndAt: pkg.scheduledEndAt ? new Date(pkg.scheduledEndAt) : null,
        isPublished: pkg.isPublished,
      },
    });

    await prisma.tryoutPackage.upsert({
      where: { id: pkg.id },
      update: {
        code: pkg.code,
        title: pkg.title,
        packageNumber: resolvedNumber,
        isFree: resolvedFree,
        isPublished: pkg.isPublished,
      },
      create: {
        id: pkg.id,
        code: pkg.code,
        title: pkg.title,
        packageNumber: resolvedNumber,
        isFree: resolvedFree,
        isPublished: pkg.isPublished,
      },
    });
  }

  const pkgQuestions = SEED_PACKAGES.flatMap((pkg) =>
    pkg.questionRefs.map((ref) => ({
      packageId: pkg.id,
      questionId: ref.questionId,
      questionNumber: ref.questionNumber,
    }))
  );
  console.log(`[seed] Seeding ${pkgQuestions.length} exam package question links...`);
  for (const batch of chunk(pkgQuestions, 500)) {
    await prisma.examPackageQuestion.createMany({
      data: batch,
      skipDuplicates: true,
    });
  }

  console.log(`[seed] Seeding ${SEED_RANKING_SNAPSHOTS.length} ranking snapshots...`);
  for (const snap of SEED_RANKING_SNAPSHOTS) {
    await prisma.formationRankingSnapshot.upsert({
      where: {
        packageId_formationId: { packageId: snap.packageId, formationId: snap.formationId },
      },
      update: {
        participantCount: snap.participantCount,
        skbCutoffRank: snap.skbCutoffRank,
        skbCutoffScore: snap.skbCutoffScore,
        medianScore: snap.medianScore,
        p90Score: snap.p90Score,
      },
      create: {
        packageId: snap.packageId,
        formationId: snap.formationId,
        participantCount: snap.participantCount,
        skbCutoffRank: snap.skbCutoffRank,
        skbCutoffScore: snap.skbCutoffScore,
        medianScore: snap.medianScore,
        p90Score: snap.p90Score,
      },
    });
  }

  console.log('[seed] Done seeding full bank soal SKD CPNS 2026!');
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
