import { PrismaClient } from '@prisma/client';
import {
  SEED_FORMATIONS,
  SEED_MATERIALS,
  SEED_PACKAGES,
  SEED_PINNED_FORMATIONS,
  SEED_QUESTIONS,
  SEED_RANKING_SNAPSHOTS,
  SEED_REGULATIONS,
  SEED_TOPICS,
  SEED_USERS,
} from '../src/data/seed-data.js';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Sahabat CPNS 2026 PostgreSQL database...');

  for (const reg of SEED_REGULATIONS) {
    await prisma.examRegulation.upsert({
      where: {
        fiscalYear_track: {
          fiscalYear: reg.fiscalYear,
          track: reg.track,
        },
      },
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

  for (const mat of SEED_MATERIALS) {
    await prisma.learningMaterial.upsert({
      where: { slug: mat.slug },
      update: {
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

  for (const question of SEED_QUESTIONS) {
    await prisma.question.upsert({
      where: { id: question.id },
      update: {
        topicId: question.topicId,
        category: question.category,
        subTopicTag: question.subTopicTag,
        difficulty: question.difficulty,
        questionText: question.questionText,
        imageUrl: question.imageUrl,
        explanationMarkdown: question.explanationMarkdown,
        isMiniQuizOnly: question.isMiniQuizOnly,
      },
      create: {
        id: question.id,
        topicId: question.topicId,
        category: question.category,
        subTopicTag: question.subTopicTag,
        difficulty: question.difficulty,
        questionText: question.questionText,
        imageUrl: question.imageUrl,
        explanationMarkdown: question.explanationMarkdown,
        isMiniQuizOnly: question.isMiniQuizOnly,
      },
    });

    for (const opt of question.options) {
      await prisma.questionOption.upsert({
        where: {
          questionId_optionKey: {
            questionId: question.id,
            optionKey: opt.optionKey,
          },
        },
        update: {
          optionText: opt.optionText,
          imageUrl: opt.imageUrl ?? null,
          isCorrect: opt.isCorrect,
          scoreWeight: opt.scoreWeight,
          rationale: opt.rationale ?? null,
        },
        create: {
          questionId: question.id,
          optionKey: opt.optionKey,
          optionText: opt.optionText,
          imageUrl: opt.imageUrl ?? null,
          isCorrect: opt.isCorrect,
          scoreWeight: opt.scoreWeight,
          rationale: opt.rationale ?? null,
        },
      });
    }
  }

  for (const pkg of SEED_PACKAGES) {
    await prisma.examPackage.upsert({
      where: { code: pkg.code },
      update: {
        title: pkg.title,
        description: pkg.description,
        mode: pkg.mode,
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
        totalQuestions: pkg.totalQuestions,
        twkCount: pkg.twkCount,
        tiuCount: pkg.tiuCount,
        tkpCount: pkg.tkpCount,
        scheduledStartAt: pkg.scheduledStartAt ? new Date(pkg.scheduledStartAt) : null,
        scheduledEndAt: pkg.scheduledEndAt ? new Date(pkg.scheduledEndAt) : null,
        isPublished: pkg.isPublished,
      },
    });

    for (const ref of pkg.questionRefs) {
      await prisma.examPackageQuestion.upsert({
        where: {
          packageId_questionNumber: {
            packageId: pkg.id,
            questionNumber: ref.questionNumber,
          },
        },
        update: { questionId: ref.questionId },
        create: {
          packageId: pkg.id,
          questionId: ref.questionId,
          questionNumber: ref.questionNumber,
        },
      });
    }
  }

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
      where: {
        userId_formationId: {
          userId: pin.userId,
          formationId: pin.formationId,
        },
      },
      update: {
        isPrimary: pin.isPrimary,
        slotOrder: pin.slotOrder,
      },
      create: {
        id: pin.id,
        userId: pin.userId,
        formationId: pin.formationId,
        isPrimary: pin.isPrimary,
        slotOrder: pin.slotOrder,
      },
    });
  }

  for (const snap of SEED_RANKING_SNAPSHOTS) {
    await prisma.formationRankingSnapshot.upsert({
      where: {
        packageId_formationId: {
          packageId: snap.packageId,
          formationId: snap.formationId,
        },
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

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
