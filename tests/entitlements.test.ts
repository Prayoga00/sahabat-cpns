import { beforeEach, describe, expect, it } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { InMemoryExamCache, resetExamCacheForTests } from '../api/_lib/cache.js';
import { LocalSeedRepository, resetRepositoryForTests } from '../api/_lib/repository.js';
import {
  createTransactionService,
  getAnalyticsService,
  getEntitlementsService,
  getMaterialsService,
  processPaymentWebhookService,
  registerAuthService,
  signPaymentWebhook,
  startDrillingService,
  startExamService,
  submitExamService,
  unlockTryoutPackageService,
} from '../api/_lib/services.js';
import materialsHandler from '../api/materials/index.js';
import packagesHandler from '../api/packages/index.js';
import {
  DEFAULT_MANDIRI_PACKAGE_ID,
  SEED_PACKAGES,
  SEED_QUESTIONS,
} from '../src/data/seed-data.js';

function createMockRes() {
  const headers: Record<string, string | string[]> = {};
  let statusCode = 200;
  let body: unknown;
  const res = {
    setHeader(name: string, val: string | string[]) {
      headers[name.toLowerCase()] = val;
      return this;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: unknown) {
      body = data;
      return this;
    },
    end() {
      return this;
    },
  } as unknown as VercelResponse;
  return {
    res,
    getStatus: () => statusCode,
    getBody: <T>() => body as T,
    getHeaders: () => headers,
  };
}

async function createFreshUser() {
  const registered = await registerAuthService({
    fullName: 'Aulia Putri Calon ASN',
    email: `aulia.${Date.now()}.${Math.random().toString(16).slice(2, 6)}@gmail.com`,
    password: 'PasswordKuat#2026',
  });
  return registered.response.user;
}

describe('Sistem Kuota Paket TO, All-Access, Checkout QRIS & Paywall', () => {
  let repo: LocalSeedRepository;

  beforeEach(() => {
    repo = new LocalSeedRepository();
    resetRepositoryForTests(repo);
    resetExamCacheForTests(new InMemoryExamCache());
  });

  it('TO Paket Nomor 1 gratis, sedangkan Paket #2+ terkunci tanpa kuota atau All-Access', async () => {
    const part1 = SEED_PACKAGES.find((p) => p.code === 'SKD-2026-PART-01')!;
    const part2 = SEED_PACKAGES.find((p) => p.code === 'SKD-2026-PART-02')!;
    expect(part1.isFree).toBe(true);
    expect(part1.packageNumber).toBe(1);
    expect(part2.isFree).toBe(false);
    expect(part2.packageNumber).toBe(2);

    const user = await createFreshUser();
    const initialEnt = await getEntitlementsService(user.id);
    expect(initialEnt.entitlement).toMatchObject({
      hasAllAccess: false,
      tryoutQuota: 0,
      drillingQuota: 0,
      hasUnlimitedDrilling: false,
      unlockedPackageIds: [],
    });

    // Paket 1 dapat langsung dikerjakan gratis oleh user yang login
    const freeStart = await startExamService({
      packageId: DEFAULT_MANDIRI_PACKAGE_ID,
      userId: user.id,
    });
    expect(freeStart.packageId).toBe(DEFAULT_MANDIRI_PACKAGE_ID);
    expect(freeStart.questions).toHaveLength(110);

    // Paket 2 ditolak 403 PAYMENT_REQUIRED sebelum membeli kuota / All-Access
    await expect(
      startExamService({ packageId: part2.id, userId: user.id })
    ).rejects.toMatchObject({
      code: 'PAYMENT_REQUIRED',
      statusCode: 403,
      details: {
        lockType: 'TRYOUT_PACKAGE',
        packageId: part2.id,
        canUseQuota: false,
        tryoutQuota: 0,
      },
    });
  });

  it('Checkout /api/create-transaction & webhook idempoten menambahkan kuota SATUAN_1, BUNDLING_3/6/12 & ALL_ACCESS', async () => {
    const user = await createFreshUser();

    // 1. SATUAN_1 => +1 TO, +1 Drilling, Rp 15.000
    const inv1 = await createTransactionService({
      packageCode: 'SATUAN_1',
      userId: user.id,
    });
    expect(inv1.transaction.amount).toBe(15000);
    expect(inv1.transaction.status).toBe('pending');
    expect(inv1.qrCodeDataUrl.startsWith('data:image/svg+xml')).toBe(true);
    expect(inv1.qrisPayload).toContain(inv1.transaction.orderId);
    expect(inv1.qrisPayload).toContain('COM.GO-JEK.WWW');
    expect(inv1.qrisPayload).toContain('ID1026678576483');
    expect(inv1.qrisPayload).toContain('540515000');
    expect(inv1.staticQrisPayload).toContain('ID1026678576483');
    expect(inv1.merchantNmid).toBe('ID1026678576483');

    // Tolak signature webhook tidak valid
    await expect(
      processPaymentWebhookService({
        orderId: inv1.transaction.orderId,
        status: 'paid',
        signature: 'bad-signature',
      })
    ).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      statusCode: 401,
    });

    // Aktivasi pertama sukses
    const paid1 = await processPaymentWebhookService({
      orderId: inv1.transaction.orderId,
      status: 'paid',
      signature: inv1.confirmSignature,
    });
    expect(paid1.newlyPaid).toBe(true);
    expect(paid1.transaction.status).toBe('paid');
    expect(paid1.entitlement.tryoutQuota).toBe(1);
    expect(paid1.entitlement.drillingQuota).toBe(1);

    // Webhook duplikat wajib idempoten & tidak menggandakan kuota
    const dup1 = await processPaymentWebhookService({
      orderId: inv1.transaction.orderId,
      status: 'paid',
      signature: signPaymentWebhook(inv1.transaction.orderId, 'paid'),
    });
    expect(dup1.newlyPaid).toBe(false);
    expect(dup1.entitlement.tryoutQuota).toBe(1);
    expect(dup1.entitlement.drillingQuota).toBe(1);

    // 2. BUNDLING_3 => +3 TO, +12 Drilling
    const inv3 = await createTransactionService({
      packageCode: 'BUNDLING_3',
      userId: user.id,
    });
    const paid3 = await processPaymentWebhookService({
      orderId: inv3.transaction.orderId,
      status: 'paid',
      signature: inv3.confirmSignature,
    });
    expect(paid3.entitlement.tryoutQuota).toBe(4);
    expect(paid3.entitlement.drillingQuota).toBe(13);

    // 3. BUNDLING_6 => +6 TO, +30 Drilling
    const inv6 = await createTransactionService({
      packageCode: 'BUNDLING_6',
      userId: user.id,
    });
    const paid6 = await processPaymentWebhookService({
      orderId: inv6.transaction.orderId,
      status: 'paid',
      signature: inv6.confirmSignature,
    });
    expect(paid6.entitlement.tryoutQuota).toBe(10);
    expect(paid6.entitlement.drillingQuota).toBe(43);

    // 4. BUNDLING_12 => +12 TO + Unlimited Drilling
    const inv12 = await createTransactionService({
      packageCode: 'BUNDLING_12',
      userId: user.id,
    });
    const paid12 = await processPaymentWebhookService({
      orderId: inv12.transaction.orderId,
      status: 'paid',
      signature: inv12.confirmSignature,
    });
    expect(paid12.entitlement.tryoutQuota).toBe(22);
    expect(paid12.entitlement.hasUnlimitedDrilling).toBe(true);
    expect(paid12.entitlement.hasAllAccess).toBe(false);

    // 5. ALL_ACCESS => hasAllAccess = true & payload QRIS nominal Rp 99.000
    const invAll = await createTransactionService({
      packageCode: 'ALL_ACCESS',
      userId: user.id,
    });
    expect(invAll.qrisPayload).toContain('COM.GO-JEK.WWW');
    expect(invAll.qrisPayload).toContain('ID1026678576483');
    expect(invAll.qrisPayload).toContain('540599000');
    const paidAll = await processPaymentWebhookService({
      orderId: invAll.transaction.orderId,
      status: 'paid',
      signature: invAll.confirmSignature,
    });
    expect(paidAll.entitlement.hasAllAccess).toBe(true);
    expect(paidAll.entitlement.hasUnlimitedDrilling).toBe(true);

    // Di mode production tanpa ALLOW_PAYMENT_SIMULATION, confirmSignature tidak dibocorkan ke client
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSim = process.env.ALLOW_PAYMENT_SIMULATION;
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_PAYMENT_SIMULATION;
    try {
      const prodInv = await createTransactionService({
        packageCode: 'BUNDLING_6',
        userId: user.id,
      });
      expect(prodInv.simulatedGateway).toBe(false);
      expect(prodInv.confirmSignature).toBeUndefined();
      expect(prodInv.qrisPayload).toContain('540530000');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevSim !== undefined) process.env.ALLOW_PAYMENT_SIMULATION = prevSim;
    }
  });

  it('Klaim 1 kuota membuka Paket #2+ permanen dan membuka Pembahasan TO', async () => {
    const part2 = SEED_PACKAGES.find((p) => p.code === 'SKD-2026-PART-02')!;
    const part3 = SEED_PACKAGES.find((p) => p.code === 'SKD-2026-PART-03')!;
    const user = await createFreshUser();

    // Beli 1 paket satuan
    const inv = await createTransactionService({
      packageCode: 'SATUAN_1',
      userId: user.id,
    });
    await processPaymentWebhookService({
      orderId: inv.transaction.orderId,
      status: 'paid',
      signature: inv.confirmSignature,
    });

    // Tanpa consumeQuota -> meminta konfirmasi memakai kuota
    await expect(
      startExamService({ packageId: part2.id, userId: user.id })
    ).rejects.toMatchObject({
      code: 'PAYMENT_REQUIRED',
      statusCode: 403,
      details: { canUseQuota: true, tryoutQuota: 1 },
    });

    // Klaim 1 kuota untuk Part 2
    const unlock1 = await unlockTryoutPackageService({
      packageId: part2.id,
      userId: user.id,
    });
    expect(unlock1.unlocked).toBe(true);
    expect(unlock1.consumedQuota).toBe(true);
    expect(unlock1.entitlement.tryoutQuota).toBe(0);
    expect(unlock1.entitlement.unlockedPackageIds).toContain(part2.id);

    // Klaim ulang Part 2 tidak memotong kuota lagi
    const unlockAgain = await unlockTryoutPackageService({
      packageId: part2.id,
      userId: user.id,
    });
    expect(unlockAgain.consumedQuota).toBe(false);
    expect(unlockAgain.entitlement.unlockedPackageIds).toHaveLength(1);

    // Part 2 sekarang bisa dikerjakan & pembahasannya terbuka
    const started2 = await startExamService({
      packageId: part2.id,
      userId: user.id,
    });
    const submitted2 = await submitExamService({
      attemptId: started2.attemptId,
      fallbackAnswers: [
        {
          questionId: started2.questions[0]!.id,
          option: 'A',
          isDoubtful: false,
          timeSpentSec: 12,
        },
      ],
    });
    const analytics2 = await getAnalyticsService(submitted2.attemptId, 'ALL', {
      actorUserId: user.id,
    });
    expect(analytics2.reviewLocked).toBe(false);
    expect(analytics2.answers.length).toBeGreaterThan(0);

    // Simulasikan attempt selesai pada Part 3 yang terkunci -> Pembahasan teredaksi
    const reg = await repo.getRegulationByTrack('UMUM');
    const attempt3 = await repo.createAttempt({
      userId: user.id,
      packageId: part3.id,
      regulationId: reg!.id,
      appliedTrack: 'UMUM',
      durationMinutes: 100,
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      serverEndTime: new Date(Date.now() + 3_000_000).toISOString(),
    });
    await repo.completeAttempt({
      attemptId: attempt3.id,
      submittedAt: new Date().toISOString(),
      scoreTwk: 90,
      scoreTiu: 100,
      scoreTkp: 170,
      totalScore: 360,
      isPassedTwk: true,
      isPassedTiu: true,
      isPassedTkp: true,
      isPassedPg: true,
      answeredCount: 1,
      totalTimeSpentSec: 60,
      gradedAnswers: [
        {
          questionId: SEED_QUESTIONS[0]!.id,
          questionNumber: 1,
          selectedOption: 'A',
          isCorrect: true,
          awardedScore: 5,
          isDoubtful: false,
          timeSpentSec: 60,
        },
      ],
    });

    const analytics3 = await getAnalyticsService(attempt3.id, 'ALL', {
      actorUserId: user.id,
    });
    expect(analytics3.attempt.totalScore).toBe(360);
    expect(analytics3.reviewLocked).toBe(true);
    expect(analytics3.answers).toEqual([]);
  });

  it('Drilling memvalidasi kuota, menyediakan Preview 5 soal gratis, dan mendukung Unlimited Drilling', async () => {
    const user = await createFreshUser();

    // Kuota 0 -> ditolak tanpa preview
    await expect(
      startDrillingService({
        userId: user.id,
        selectedTopicSlugs: ['tiu-verbal-silogisme'],
        questionCount: 10,
        timingMode: 'TOTAL',
        durationMinutes: 10,
        perQuestionSeconds: 50,
      })
    ).rejects.toMatchObject({
      code: 'PAYMENT_REQUIRED',
      statusCode: 403,
      details: { lockType: 'DRILLING', previewAvailable: true },
    });

    // Mode Preview gratis -> 5 soal tanpa memotong kuota
    const previewSession = await startDrillingService({
      userId: user.id,
      selectedTopicSlugs: ['tiu-verbal-silogisme'],
      questionCount: 20,
      timingMode: 'TOTAL',
      durationMinutes: 10,
      perQuestionSeconds: 50,
      preview: true,
    });
    expect(previewSession.isPreview).toBe(true);
    expect(previewSession.questions).toHaveLength(5);

    // Beli Satuan 1 -> dapat 1 kuota drilling
    const inv1 = await createTransactionService({
      packageCode: 'SATUAN_1',
      userId: user.id,
    });
    await processPaymentWebhookService({
      orderId: inv1.transaction.orderId,
      status: 'paid',
      signature: inv1.confirmSignature,
    });

    // Memakai 1 kuota drilling berhasil, lalu habis
    const drill1 = await startDrillingService({
      userId: user.id,
      selectedTopicSlugs: ['tiu-verbal-silogisme'],
      questionCount: 10,
      timingMode: 'TOTAL',
      durationMinutes: 10,
      perQuestionSeconds: 50,
    });
    expect(drill1.questions).toHaveLength(10);
    expect(drill1.isPreview).toBe(false);

    await expect(
      startDrillingService({
        userId: user.id,
        selectedTopicSlugs: ['tiu-verbal-silogisme'],
        questionCount: 10,
        timingMode: 'TOTAL',
        durationMinutes: 10,
        perQuestionSeconds: 50,
      })
    ).rejects.toMatchObject({ code: 'PAYMENT_REQUIRED' });

    // Beli BUNDLING_12 -> drilling unlimited
    const inv12 = await createTransactionService({
      packageCode: 'BUNDLING_12',
      userId: user.id,
    });
    await processPaymentWebhookService({
      orderId: inv12.transaction.orderId,
      status: 'paid',
      signature: inv12.confirmSignature,
    });
    const unlimited1 = await startDrillingService({
      userId: user.id,
      selectedTopicSlugs: ['tiu-numerik-perbandingan'],
      questionCount: 10,
      timingMode: 'TOTAL',
      durationMinutes: 10,
      perQuestionSeconds: 50,
    });
    expect(unlimited1.questions).toHaveLength(10);
  });

  it('Materi TIU mengembalikan daftar bab tanpa isi/cheatsheet sebelum All-Access dan membuka otomatis sesudah All-Access', async () => {
    const user = await createFreshUser();

    const lockedMats = await getMaterialsService({}, { actorUserId: user.id });
    const twkMat = lockedMats.materials.find((m) => m.category === 'TWK')!;
    const tiuMats = lockedMats.materials.filter((m) => m.category === 'TIU');
    expect(twkMat.isLocked).toBe(false);
    expect(twkMat.contentMarkdown.length).toBeGreaterThan(20);
    expect(tiuMats.length).toBeGreaterThanOrEqual(8);
    for (const m of tiuMats) {
      expect(m.title.length).toBeGreaterThan(3);
      expect(m.isLocked).toBe(true);
      expect(m.contentMarkdown).toBe('');
      expect(m.cheatsheetMarkdown).toBe('');
    }

    // Endpoint /api/materials wajib mengirim Cache-Control: no-store
    const matRes = createMockRes();
    await materialsHandler(
      {
        method: 'GET',
        headers: {},
        query: { category: 'TIU', userId: user.id },
      } as unknown as VercelRequest,
      matRes.res
    );
    expect(matRes.getStatus()).toBe(200);
    expect(matRes.getHeaders()['cache-control']).toContain('no-store');
    expect(
      matRes.getBody<{ materials: Array<{ isLocked?: boolean }> }>().materials[0]
        ?.isLocked
    ).toBe(true);

    // Upgrade ALL_ACCESS via HTTP /api/packages handlers
    const txRes = createMockRes();
    await packagesHandler(
      {
        method: 'POST',
        headers: {},
        query: { resource: 'create-transaction' },
        body: { packageCode: 'ALL_ACCESS', userId: user.id },
      } as unknown as VercelRequest,
      txRes.res
    );
    expect(txRes.getStatus()).toBe(200);
    const createdTx = txRes.getBody<{
      transaction: { orderId: string };
      confirmSignature: string;
    }>();

    const whRes = createMockRes();
    await packagesHandler(
      {
        method: 'POST',
        headers: { 'x-signature': createdTx.confirmSignature },
        query: { resource: 'payment-webhook' },
        body: {
          orderId: createdTx.transaction.orderId,
          status: 'paid',
        },
      } as unknown as VercelRequest,
      whRes.res
    );
    expect(whRes.getStatus()).toBe(200);

    const unlockedMats = await getMaterialsService({}, { actorUserId: user.id });
    const unlockedTiu = unlockedMats.materials.filter((m) => m.category === 'TIU');
    for (const m of unlockedTiu) {
      expect(m.isLocked).toBe(false);
      expect(m.contentMarkdown.length).toBeGreaterThan(20);
      expect(m.cheatsheetMarkdown.length).toBeGreaterThan(10);
    }
  });

  it('Akun prayogatama00@gmail.com memperoleh full All-Access seluruh paket TO, pembahasan, drilling tanpa batas, dan materi TIU', async () => {
    const repo = new LocalSeedRepository();
    resetRepositoryForTests(repo);
    const vip = await repo.registerAuthAccount({
      fullName: 'prayogatama',
      email: 'prayogatama00@gmail.com',
      password: 'PasswordKuat2026!',
    });

    const entRes = await getEntitlementsService(vip.user.id);
    expect(entRes.entitlement.hasAllAccess).toBe(true);
    expect(entRes.entitlement.hasUnlimitedDrilling).toBe(true);
    expect(entRes.entitlement.unlockedPackageIds).toHaveLength(22);

    // Paket berbayar (Part 2+) dapat langsung dimulai & direview pembahasannya
    const paidPkg = SEED_PACKAGES.find((p) => p.partNumber === 2)!;
    const exam = await startExamService({
      packageId: paidPkg.id,
      userId: vip.user.id,
    });
    expect(exam.questions).toHaveLength(110);
    const submitted = await submitExamService({ attemptId: exam.attemptId });
    const analytics = await getAnalyticsService(submitted.attemptId, 'ALL', {
      actorUserId: vip.user.id,
    });
    expect(analytics.reviewLocked).toBe(false);
    expect(analytics.answers).toHaveLength(110);

    // Semua materi TIU terbuka tanpa gembok
    const mats = await getMaterialsService({ category: 'TIU' }, { actorUserId: vip.user.id });
    expect(mats.materials.every((m) => !m.isLocked && m.contentMarkdown.length > 20)).toBe(true);

    // Drilling seluruh kategori TWK/TIU/TKP dapat dijalankan berulang kali
    const drill = await startDrillingService({
      userId: vip.user.id,
      selectedTopicSlugs: ['tiu-numerik-berhitung-deret'],
      questionCount: 15,
      timingMode: 'TOTAL',
      durationMinutes: 10,
      perQuestionSeconds: 50,
    });
    expect(drill.isPreview).toBe(false);
    expect(drill.questions).toHaveLength(15);
  });
});
