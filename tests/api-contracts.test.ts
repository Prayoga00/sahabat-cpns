import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { InMemoryExamCache, resetExamCacheForTests } from '../api/_lib/cache.js';
import { LocalSeedRepository, resetRepositoryForTests } from '../api/_lib/repository.js';
import {
  DomainApiError,
  getAnalyticsService,
  getDrillingMetaService,
  getDrillingResultService,
  getFormationsService,
  getMaterialsService,
  getPackagesService,
  getPinnedFormationsService,
  getProfileService,
  getRegulationsService,
  listAttemptsService,
  listDrillingHistoryService,
  pinFormationService,
  startDrillingService,
  startExamService,
  submitDrillingService,
  submitExamService,
  syncAnswerService,
  syncDrillingService,
  unpinFormationService,
  updateProfileTrackService,
} from '../api/_lib/services.js';
import { SupabaseEdgeRepository } from '../api/_lib/supabase-edge-repo.js';
import drillingHandler from '../api/drilling/index.js';
import examStartHandler from '../api/exam/start.js';
import examSubmitHandler from '../api/exam/submit.js';
import formationsHandler from '../api/formations/index.js';
import packagesHandler from '../api/packages/index.js';
import profileTrackHandler from '../api/profile/track.js';
import analyticsHandler from '../api/analytics/[attemptId].js';
import {
  fetchAnalytics,
  hasPersistentApi,
  listAttempts,
  resetApiClientCacheForTests,
  startExam,
  submitExam,
  syncExamAnswer,
} from '../src/app/lib/api-client.js';
import {
  fetchCurrentSession,
  loginWithEmail,
  logoutPortal,
  registerAccount,
} from '../src/app/lib/auth-client.js';
import { resetAuthScopeForTests } from '../src/app/lib/auth-scope.js';
import {
  ALL_SEED_QUESTIONS,
  DEFAULT_MANDIRI_PACKAGE_ID,
  DEMO_USER_ID,
  SEED_FORMATIONS,
  SEED_MATERIALS,
  SEED_PACKAGES,
  SEED_QUESTIONS,
  SEED_TOPICS,
} from '../src/data/seed-data.js';
import { generateTotpCode, verifyTotpCode } from '../api/_lib/totp.js';
import {
  generateTotpBrowser,
  verifyTotpBrowser,
} from '../src/app/lib/totp-browser.js';

describe('Sahabat CPNS 2026 — Domain, Skoring & Kontrak API Lokal', () => {
  beforeEach(() => {
    resetRepositoryForTests(new LocalSeedRepository());
    resetExamCacheForTests(new InMemoryExamCache());
  });

  it('Epic 1: mengkalibrasi durasi 130 menit untuk Disabilitas Sensorik Netra dan 100 menit untuk Umum', async () => {
    const regs = await getRegulationsService(2026);
    expect(regs.regulations).toHaveLength(6);

    const netraProfile = await updateProfileTrackService({
      userId: DEMO_USER_ID,
      selectedTrack: 'DISABILITY_NETRA',
    });
    expect(netraProfile.appliedRegulation.durationMinutes).toBe(130);

    const examNetra = await startExamService({
      packageId: DEFAULT_MANDIRI_PACKAGE_ID,
      userId: DEMO_USER_ID,
    });
    expect(examNetra.durationMinutes).toBe(130);

    const diffMs =
      Date.parse(examNetra.serverEndTime) - Date.parse(examNetra.startedAt);
    expect(diffMs).toBe(130 * 60_000);
  });

  it('Epic 2: menyediakan kurikulum materi 2026 TWK, TIU, TKP lengkap beserta cheatsheet', async () => {
    const tiu = await getMaterialsService({ category: 'TIU' });
    const slugs = tiu.topics.map((t) => t.slug);
    expect(slugs).toContain('tiu-verbal-induktif');
    expect(slugs).toContain('tiu-figural-matriks');
    expect(tiu.materials.length).toBeGreaterThanOrEqual(8);
    expect(tiu.materials[0]?.cheatsheetMarkdown).toContain('Cheatsheet');
  });

  it('Epic 3: menyembunyikan kunci jawaban saat /api/exam/start (Anti-Cheat) & memulihkan draft saat reconnect', async () => {
    const clockStart = new Date('2026-08-01T02:00:00.000Z');
    const started = await startExamService(
      { packageId: DEFAULT_MANDIRI_PACKAGE_ID, userId: DEMO_USER_ID },
      { now: () => clockStart }
    );

    expect(started.resumed).toBe(false);
    expect(started.questions).toHaveLength(110);
    expect(started.questions.filter((q) => q.category === 'TWK')).toHaveLength(30);
    expect(started.questions.filter((q) => q.category === 'TIU')).toHaveLength(35);
    expect(started.questions.filter((q) => q.category === 'TKP')).toHaveLength(45);

    const firstQuestion = started.questions[0]!;
    expect('explanationMarkdown' in firstQuestion).toBe(false);
    expect('isCorrect' in firstQuestion.options[0]!).toBe(false);
    expect('scoreWeight' in firstQuestion.options[0]!).toBe(false);

    // Simulasi auto-save jawaban ke cache
    const syncRes = await syncAnswerService(
      {
        attemptId: started.attemptId,
        questionId: firstQuestion.id,
        questionNumber: 1,
        option: 'A',
        isDoubtful: true,
        timeSpentSec: 47,
      },
      { now: () => new Date('2026-08-01T02:00:47.000Z') }
    );
    expect(syncRes.storageBackend).toBe('memory');
    expect(syncRes.serverRemainingSec).toBe(100 * 60 - 47);

    // Simulasi refresh browser -> memulihkan attempt dan draft jawaban
    const resumed = await startExamService(
      { packageId: DEFAULT_MANDIRI_PACKAGE_ID, userId: DEMO_USER_ID },
      { now: () => new Date('2026-08-01T02:01:10.000Z') }
    );
    expect(resumed.resumed).toBe(true);
    expect(resumed.attemptId).toBe(started.attemptId);
    expect(resumed.savedAnswers).toHaveLength(1);
    expect(resumed.savedAnswers[0]?.option).toBe('A');
    expect(resumed.savedAnswers[0]?.isDoubtful).toBe(true);
  });

  it('Epic 3: menolak sync-answer apabila melewati serverEndTime + 5 detik toleransi', async () => {
    const clockStart = new Date('2026-08-01T02:00:00.000Z');
    const started = await startExamService(
      { packageId: DEFAULT_MANDIRI_PACKAGE_ID },
      { now: () => clockStart }
    );

    const lateTime = new Date(Date.parse(started.serverEndTime) + 6_000);
    await expect(
      syncAnswerService(
        {
          attemptId: started.attemptId,
          questionId: started.questions[0]!.id,
          option: 'B',
          isDoubtful: false,
          timeSpentSec: 30,
        },
        { now: () => lateTime }
      )
    ).rejects.toMatchObject({
      code: 'EXAM_EXPIRED',
      statusCode: 410,
    });
  });

  it('Epic 3 & 4: menghitung skor TWK/TIU/TKP, validasi PG, idempoten submit & analitik lengkap', async () => {
    const started = await startExamService({
      packageId: DEFAULT_MANDIRI_PACKAGE_ID,
    });

    // Jawab seluruh 110 soal dengan opsi terbaik agar lulus Passing Grade
    for (let i = 0; i < SEED_QUESTIONS.length; i++) {
      const q = SEED_QUESTIONS[i]!;
      const bestOption =
        q.category === 'TKP'
          ? q.options.slice().sort((a, b) => b.scoreWeight - a.scoreWeight)[0]!
          : q.options.find((o) => o.isCorrect)!;

      // Sengaja buat 1 soal TWK salah & 1 soal TKP poin 4 & 1 soal kosong untuk uji filter analitik
      let chosen: 'A' | 'B' | 'C' | 'D' | 'E' | null = bestOption.optionKey;
      if (i === 0) {
        chosen = q.options.find((o) => !o.isCorrect)!.optionKey;
      } else if (i === 1) {
        chosen = null;
      } else if (q.category === 'TKP' && i === 65) {
        chosen = q.options.find((o) => o.scoreWeight === 4)!.optionKey;
      }

      if (chosen !== null) {
        await syncAnswerService({
          attemptId: started.attemptId,
          questionId: q.id,
          questionNumber: i + 1,
          option: chosen,
          isDoubtful: false,
          timeSpentSec: i === 10 ? 185 : 45,
        });
      }
    }

    const submitted = await submitExamService({ attemptId: started.attemptId });
    expect(submitted.scoreTwk).toBe(28 * 5); // 28 benar dari 30
    expect(submitted.scoreTiu).toBe(35 * 5); // 35 benar dari 35
    expect(submitted.scoreTkp).toBe(44 * 5 + 4); // 44 poin 5 + 1 poin 4
    expect(submitted.totalScore).toBe(140 + 175 + 224);
    expect(submitted.passingGradeCheck.isPassedPg).toBe(true);
    expect(submitted.answeredCount).toBe(109);

    // Submit ulang harus ditolak secara idempoten
    await expect(
      submitExamService({ attemptId: started.attemptId })
    ).rejects.toBeInstanceOf(DomainApiError);

    // Cek Dashboard Analisa
    const analytics = await getAnalyticsService(started.attemptId, 'ALL');
    expect(analytics.timeStats.idealSecPerQuestion).toBe(54.5);
    expect(analytics.timeStats.slowestQuestions[0]?.questionNumber).toBe(11);
    expect(analytics.timeStats.slowestQuestions[0]?.timeSpentSec).toBe(185);
    expect(analytics.ranking3x.length).toBeGreaterThanOrEqual(1);
    expect(analytics.ranking3x[0]?.skbSlotCapacity).toBe(
      analytics.ranking3x[0]!.quota * 3
    );
    expect(analytics.ranking3x[0]?.within3xSkbQuota).toBe(true);

    // Cek urutan opsi TKP pada pembahasan (harus 5 -> 1)
    const tkpReview = analytics.answers.find((a) => a.category === 'TKP')!;
    expect(tkpReview.options.map((o) => o.scoreWeight)).toEqual([5, 4, 3, 2, 1]);

    // Cek filter WRONG, UNANSWERED, dan TKP_BELOW_5
    const wrongOnly = await getAnalyticsService(started.attemptId, 'WRONG');
    expect(wrongOnly.answers.some((a) => a.questionNumber === 1)).toBe(true);

    const unansweredOnly = await getAnalyticsService(
      started.attemptId,
      'UNANSWERED'
    );
    expect(unansweredOnly.answers).toHaveLength(1);
    expect(unansweredOnly.answers[0]?.questionNumber).toBe(2);

    const tkpBelow5 = await getAnalyticsService(
      started.attemptId,
      'TKP_BELOW_5'
    );
    expect(tkpBelow5.answers.some((a) => a.questionNumber === 66)).toBe(true);
  });

  it('Epic 5: filter formasi multi-kriteria dan batas maksimal pin 1 utama + 2 pembanding', async () => {
    const res = await getFormationsService({
      edu: 'D4_S1',
      major: 'Teknik Informatika',
      institution: 'Kementerian',
    });

    expect(res.items.length).toBeGreaterThanOrEqual(2);
    expect(
      res.items.every(
        (f) =>
          f.educationLevel === 'D4_S1' &&
          f.institutionName.toLowerCase().includes('kementerian')
      )
    ).toBe(true);

    // User demo sudah punya 2 pin awal; tambah pin ke-3 berhasil, ke-4 ditolak
    const thirdId = SEED_FORMATIONS[3]!.id;
    const fourthId = SEED_FORMATIONS[4]!.id;

    const afterThird = await pinFormationService({
      userId: DEMO_USER_ID,
      formationId: thirdId,
      isPrimary: false,
    });
    expect(afterThird.pinned).toHaveLength(3);

    await expect(
      pinFormationService({
        userId: DEMO_USER_ID,
        formationId: fourthId,
        isPrimary: false,
      })
    ).rejects.toMatchObject({
      code: 'PIN_LIMIT_REACHED',
      statusCode: 409,
    });

    const afterUnpin = await unpinFormationService(thirdId, DEMO_USER_ID);
    expect(afterUnpin.pinned).toHaveLength(2);
  });

  it('Handler HTTP Vercel mengembalikan header Cache-Control dan status yang tepat', async () => {
    const makeMockRes = () => {
      const headers = new Map<string, string | string[]>();
      let status = 200;
      let jsonPayload: unknown;
      const res = {
        setHeader(k: string, v: string | string[]) {
          headers.set(k.toLowerCase(), v);
          return res;
        },
        status(code: number) {
          status = code;
          return res;
        },
        json(payload: unknown) {
          jsonPayload = payload;
          return res;
        },
        end() {
          return res;
        },
      };
      return {
        res: res as unknown as VercelResponse,
        getStatus: () => status,
        getHeader: (k: string) => headers.get(k.toLowerCase()),
        getJson: () => jsonPayload,
      };
    };

    const formRes = makeMockRes();
    await formationsHandler(
      {
        method: 'GET',
        query: { edu: 'D4_S1', major: 'Teknik Informatika' },
      } as unknown as VercelRequest,
      formRes.res
    );
    expect(formRes.getStatus()).toBe(200);
    expect(formRes.getHeader('cache-control')).toContain('s-maxage=3600');

    const startRes = makeMockRes();
    await examStartHandler(
      {
        method: 'POST',
        body: { packageId: DEFAULT_MANDIRI_PACKAGE_ID },
        query: {},
      } as unknown as VercelRequest,
      startRes.res
    );
    expect(startRes.getStatus()).toBe(200);
    expect(startRes.getHeader('cache-control')).toContain('no-store');
  });

  it('Distribusi adil & acak 760 soal TWK Google Drive ke seluruh 22 paket Tryout tanpa duplikasi lintas paket', () => {
    expect(SEED_PACKAGES).toHaveLength(22);
    const questionMap = new Map(ALL_SEED_QUESTIONS.map((q) => [q.id, q]));
    const globalTwkIds = new Set<string>();

    for (const pkg of SEED_PACKAGES) {
      expect(pkg.questionRefs).toHaveLength(110);
      const twkQuestions = pkg.questionRefs
        .map((r) => questionMap.get(r.questionId)!)
        .filter((q) => q.category === 'TWK');

      expect(twkQuestions).toHaveLength(30);

      const topicCounts = new Map<string, number>();
      for (const q of twkQuestions) {
        expect(globalTwkIds.has(q.id)).toBe(false);
        globalTwkIds.add(q.id);
        topicCounts.set(q.topicSlug, (topicCounts.get(q.topicSlug) ?? 0) + 1);
      }

      // Setiap paket wajib memuat proporsi adil ke-8 topik TWK
      expect(topicCounts.size).toBe(8);
      expect(topicCounts.get('twk-bela-negara')).toBe(6);
      expect(topicCounts.get('twk-empat-konsensus')).toBe(6);
      expect(topicCounts.get('twk-integritas')).toBe(5);
      expect(topicCounts.get('twk-nasionalisme')).toBe(4);
      expect(topicCounts.get('twk-bahasa-indonesia')).toBe(4);
      expect(topicCounts.get('twk-uud-1945-amandemen')).toBe(3);
      expect(topicCounts.get('twk-tata-negara-hubungan-internasional')).toBe(1);
      expect(topicCounts.get('twk-checks-and-balances')).toBe(1);

      // Pastikan urutan topik diacak (tidak mengelompok bertumpuk di awal)
      const firstSixTopics = new Set(
        twkQuestions.slice(0, 6).map((q) => q.topicSlug)
      );
      expect(firstSixTopics.size).toBeGreaterThanOrEqual(3);
    }

    expect(globalTwkIds.size).toBe(660);
  });

  it('Distribusi adil & acak 440 soal TKP Google Drive ke seluruh 22 paket Tryout lengkap dengan jawaban dan pembahasan', () => {
    expect(SEED_PACKAGES).toHaveLength(22);
    const questionMap = new Map(ALL_SEED_QUESTIONS.map((q) => [q.id, q]));
    const firstNinePkgTkpIds = new Set<string>();
    const allUsedTkpIds = new Set<string>();

    for (let pkgIdx = 0; pkgIdx < SEED_PACKAGES.length; pkgIdx++) {
      const pkg = SEED_PACKAGES[pkgIdx]!;
      const tkpQuestions = pkg.questionRefs
        .map((r) => questionMap.get(r.questionId)!)
        .filter((q) => q.category === 'TKP');

      expect(tkpQuestions).toHaveLength(45);

      const pkgTkpIds = new Set<string>();
      const topicCounts = new Map<string, number>();

      for (const q of tkpQuestions) {
        expect(q.id.startsWith('019488a0-d401-')).toBe(true);
        expect(q.options.map((o) => o.scoreWeight).slice().sort((a, b) => a - b)).toEqual([
          1, 2, 3, 4, 5,
        ]);
        expect(q.options.every((o) => (o.rationale ?? '').trim().length > 4)).toBe(true);
        expect(q.explanationMarkdown.trim().length).toBeGreaterThan(30);

        expect(pkgTkpIds.has(q.id)).toBe(false);
        pkgTkpIds.add(q.id);
        allUsedTkpIds.add(q.id);
        if (pkgIdx < 9) {
          expect(firstNinePkgTkpIds.has(q.id)).toBe(false);
          firstNinePkgTkpIds.add(q.id);
        }

        topicCounts.set(q.topicSlug, (topicCounts.get(q.topicSlug) ?? 0) + 1);
      }

      // Setiap paket memuat seluruh 6 aspek TKP secara adil (7 atau 8 soal per aspek = 45)
      expect(topicCounts.size).toBe(6);
      expect(topicCounts.get('tkp-pelayanan-publik')).toBe(8);
      expect(topicCounts.get('tkp-profesionalisme')).toBe(8);
      expect(Array.from(topicCounts.values()).sort((a, b) => a - b)).toEqual([
        7, 7, 7, 8, 8, 8,
      ]);

      // Urutan aspek diacak di dalam setiap paket (tidak mengelompok bertumpuk)
      const firstEightTopics = new Set(
        tkpQuestions.slice(0, 8).map((q) => q.topicSlug)
      );
      expect(firstEightTopics.size).toBeGreaterThanOrEqual(4);
    }

    // Bundling 3 + Bundling 6 (Part 1–9) = 405 slot unik tanpa duplikasi lintas paket
    expect(firstNinePkgTkpIds.size).toBe(405);
    // Seluruh 440 soal TKP Drive terpakai merata di seluruh seri Tryout
    expect(allUsedTkpIds.size).toBe(440);
  });

  it('Distribusi adil & acak 770 soal TIU Google Drive ke seluruh 22 paket Tryout tanpa placeholder simulasi dan lengkap gambar Figural', () => {
    expect(SEED_PACKAGES).toHaveLength(22);
    const questionMap = new Map(ALL_SEED_QUESTIONS.map((q) => [q.id, q]));
    const globalTiuIds = new Set<string>();
    let figuralTotal = 0;

    for (const pkg of SEED_PACKAGES) {
      expect(pkg.questionRefs).toHaveLength(110);

      // Pastikan TIDAK ADA satupun soal simulasi buatan di paket Tryout manapun
      for (const ref of pkg.questionRefs) {
        const q = questionMap.get(ref.questionId)!;
        expect(q).toBeDefined();
        expect(q.questionText).not.toMatch(/Soal Simulasi/i);
        expect(q.explanationMarkdown).not.toMatch(/Pembahasan resmi untuk nomor/i);
        expect(q.options.every((o) => !/Pilihan [A-E] untuk soal latihan/i.test(o.optionText))).toBe(true);
      }

      const tiuQuestions = pkg.questionRefs
        .map((r) => questionMap.get(r.questionId)!)
        .filter((q) => q.category === 'TIU');

      expect(tiuQuestions).toHaveLength(35);

      const topicCounts = new Map<string, number>();
      let verbalCount = 0;
      let numerikCount = 0;
      let figuralCount = 0;

      for (const q of tiuQuestions) {
        expect(q.id.startsWith('019488a0-d301-')).toBe(true);
        expect(globalTiuIds.has(q.id)).toBe(false);
        globalTiuIds.add(q.id);

        expect(q.options).toHaveLength(5);
        expect(q.options.map((o) => o.optionKey)).toEqual(['A', 'B', 'C', 'D', 'E']);
        expect(q.options.filter((o) => o.isCorrect && o.scoreWeight === 5)).toHaveLength(1);
        expect(q.options.filter((o) => !o.isCorrect && o.scoreWeight === 0)).toHaveLength(4);
        expect(q.explanationMarkdown.trim().length).toBeGreaterThan(15);

        topicCounts.set(q.topicSlug, (topicCounts.get(q.topicSlug) ?? 0) + 1);
        if (q.topicSlug.startsWith('tiu-verbal-')) verbalCount++;
        else if (q.topicSlug.startsWith('tiu-numerik-')) numerikCount++;
        else if (q.topicSlug.startsWith('tiu-figural-')) {
          figuralCount++;
          figuralTotal++;
          expect(q.imageUrl).toBeTruthy();
        }
      }

      expect(verbalCount).toBe(10);
      expect(numerikCount).toBe(18);
      expect(figuralCount).toBe(7);

      expect(topicCounts.get('tiu-verbal-silogisme')).toBe(4);
      expect(topicCounts.get('tiu-verbal-analitis')).toBe(3);
      expect(topicCounts.get('tiu-verbal-induktif')).toBe(3);
      expect(topicCounts.get('tiu-numerik-berhitung-deret')).toBe(5);
      expect(topicCounts.get('tiu-numerik-hitung-cepat')).toBe(3);
      expect(topicCounts.get('tiu-numerik-taksiran')).toBe(3);
      expect(topicCounts.get('tiu-numerik-perbandingan')).toBe(3);
      expect(topicCounts.get('tiu-numerik-kecukupan-data')).toBe(2);
      expect(topicCounts.get('tiu-numerik-soal-cerita')).toBe(2);

      const firstNineTopics = new Set(tiuQuestions.slice(0, 9).map((q) => q.topicSlug));
      expect(firstNineTopics.size).toBeGreaterThanOrEqual(4);
    }

    expect(globalTiuIds.size).toBe(770);
    expect(figuralTotal).toBe(154);
  });

  it('Stateless Vercel fallback: client startExam -> syncExamAnswer -> submitExam -> fetchAnalytics berjalan mulus tanpa 404 lintas Lambda', async () => {
    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    const prevFetch = globalThis.fetch;

    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => {
        store.set(key, val);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
      key: (idx: number) => Array.from(store.keys())[idx] ?? null,
      get length() {
        return store.size;
      },
    };

    try {
      (globalThis as unknown as { window?: unknown }).window = {
        localStorage: mockStorage,
        location: { hostname: 'sahabat-cpns.vercel.app' },
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
      };
      resetApiClientCacheForTests();

      // Simulasikan environment Vercel tanpa DATABASE_URL (health -> databaseMode: "local")
      // dan endpoint /api/exam/* terpisah yang menolak dengan 404 bila sampai terpanggil.
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/health') {
          return new Response(
            JSON.stringify({ status: 'ok', databaseMode: 'local', cacheBackend: 'memory' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Sesi ujian tidak ditemukan' } }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const started = await startExam({ packageId: DEFAULT_MANDIRI_PACKAGE_ID });
      expect(started.questions).toHaveLength(110);

      const q1 = started.questions[0]!;
      await syncExamAnswer({
        attemptId: started.attemptId,
        questionId: q1.id,
        questionNumber: 1,
        option: 'A',
        isDoubtful: false,
        timeSpentSec: 15,
      });

      const submitted = await submitExam({
        attemptId: started.attemptId,
        packageId: started.packageId,
        appliedTrack: started.appliedTrack,
        startedAt: started.startedAt,
        serverEndTime: started.serverEndTime,
        durationMinutes: started.durationMinutes,
        fallbackAnswers: started.questions.map((q, idx) => ({
          questionId: q.id,
          option: idx === 0 ? 'A' : null,
          isDoubtful: false,
          timeSpentSec: idx === 0 ? 15 : 0,
        })),
      });

      expect(submitted.attemptId).toBe(started.attemptId);
      expect(submitted.status).toBe('SUBMITTED');
      expect(submitted.answeredCount).toBe(1);

      const history = await listAttempts();
      expect(history.some((a) => a.id === submitted.attemptId && a.status === 'SUBMITTED')).toBe(
        true
      );

      const analytics = await fetchAnalytics(submitted.attemptId);
      expect(analytics.attempt.id).toBe(submitted.attemptId);

      // Pastikan /api/exam/sync-answer & /api/exam/submit tidak menimbulkan request 404 sia-sia
      const calledExamApiUrls = fetchMock.mock.calls
        .map((c) => String(c[0]))
        .filter((u) => u.startsWith('/api/exam/'));
      expect(calledExamApiUrls).toEqual([]);

      // Fallback defensif bila localStorage dibersihkan di tengah ujian tetapi metadata paket dikirim
      store.clear();
      const recoveredSubmit = await submitExam({
        attemptId: 'orphan-lambda-attempt-id',
        packageId: DEFAULT_MANDIRI_PACKAGE_ID,
        appliedTrack: 'UMUM',
        fallbackAnswers: [
          {
            questionId: q1.id,
            option: 'B',
            isDoubtful: false,
            timeSpentSec: 20,
          },
        ],
      });
      expect(recoveredSubmit.attemptId).toBe('orphan-lambda-attempt-id');
      expect(recoveredSubmit.answeredCount).toBe(1);
    } finally {
      resetApiClientCacheForTests();
      globalThis.fetch = prevFetch;
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as unknown as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it('Server /api/exam/submit pada mode local stateless mendukung pemulihan lewat packageId & fallbackAnswers', async () => {
    const firstQuestion = SEED_QUESTIONS[0]!;
    const correctOption =
      firstQuestion.options.find((o) => o.isCorrect)?.optionKey ?? 'A';

    // Tanpa packageId: tetap mengembalikan 404 NOT_FOUND untuk attemptId asing
    await expect(
      submitExamService({ attemptId: 'non-existent-attempt' })
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });

    // Dengan packageId + fallbackAnswers: HTTP /api/exam/submit memproses skor (200 OK)
    let status = 200;
    let payload: unknown;
    const mockRes = {
      setHeader() {
        return this;
      },
      status(code: number) {
        status = code;
        return this;
      },
      json(body: unknown) {
        payload = body;
        return this;
      },
      end() {
        return this;
      },
    } as unknown as VercelResponse;

    await examSubmitHandler(
      {
        method: 'POST',
        body: {
          attemptId: 'stateless-lambda-attempt-id',
          packageId: DEFAULT_MANDIRI_PACKAGE_ID,
          appliedTrack: 'UMUM',
          fallbackAnswers: [
            {
              questionId: firstQuestion.id,
              option: correctOption,
              isDoubtful: false,
              timeSpentSec: 25,
            },
          ],
        },
        query: {},
      } as unknown as VercelRequest,
      mockRes
    );

    expect(status).toBe(200);
    expect((payload as { totalScore: number; answeredCount: number }).totalScore).toBeGreaterThanOrEqual(5);
    expect((payload as { answeredCount: number }).answeredCount).toBe(1);
  });

  it('Integritas Bank Soal 3052: seluruh topicId pertanyaan dan materi cocok kanonik dengan SEED_TOPICS', () => {
    expect(ALL_SEED_QUESTIONS).toHaveLength(3052);
    const slugToId = new Map(SEED_TOPICS.map((t) => [t.slug, t.id]));

    for (const q of ALL_SEED_QUESTIONS) {
      expect(slugToId.get(q.topicSlug)).toBe(q.topicId);
    }
    for (const m of SEED_MATERIALS) {
      expect(slugToId.get(m.topicSlug)).toBe(m.topicId);
    }
  });

  it('API /api/packages, /api/drilling, /api/profile/track, dan pemulihan draft DB lintas container bekerja end-to-end', async () => {
    const profile = await getProfileService(DEMO_USER_ID);
    expect(profile.user.id).toBe(DEMO_USER_ID);

    const pins = await getPinnedFormationsService(DEMO_USER_ID);
    expect(pins.pinned.length).toBeGreaterThanOrEqual(1);

    const pkgs = await getPackagesService();
    expect(pkgs.packages).toHaveLength(22);

    // Simulasikan sync-answer tersimpan ke DB lalu cache Redis/memory di-reset (cold Lambda)
    const started = await startExamService({ packageId: DEFAULT_MANDIRI_PACKAGE_ID });
    const q1 = started.questions[0]!;
    await syncAnswerService({
      attemptId: started.attemptId,
      questionId: q1.id,
      questionNumber: 1,
      option: 'C',
      isDoubtful: false,
      timeSpentSec: 19,
    });

    // Kosongkan cache in-memory tanpa menyentuh repository.draftAnswers
    resetExamCacheForTests(new InMemoryExamCache());
    const resumed = await startExamService({ packageId: DEFAULT_MANDIRI_PACKAGE_ID });
    expect(resumed.resumed).toBe(true);
    expect(resumed.savedAnswers[0]?.option).toBe('C');

    await submitExamService({ attemptId: started.attemptId });
    const attemptsRes = await listAttemptsService(DEMO_USER_ID);
    expect(attemptsRes.attempts.some((a) => a.id === started.attemptId && a.status === 'SUBMITTED')).toBe(
      true
    );

    // Drilling API full flow via services & HTTP handler
    const meta = await getDrillingMetaService();
    expect(meta.totalQuestions).toBe(3052);

    const drillActive = await startDrillingService({
      selectedTopicSlugs: ['twk-nasionalisme', 'twk-integritas'],
      questionCount: 20,
      timingMode: 'TOTAL',
      durationMinutes: 20,
      perQuestionSeconds: 50,
      shuffle: false,
    });
    expect(drillActive.questions).toHaveLength(20);
    expect('explanationMarkdown' in drillActive.questions[0]!).toBe(false);

    await syncDrillingService({
      sessionId: drillActive.sessionId,
      questionId: drillActive.questions[0]!.id,
      questionNumber: 1,
      option: 'A',
      isDoubtful: false,
      timeSpentSec: 12,
      currentIndex: 0,
    });

    const drillRes = await submitDrillingService({ sessionId: drillActive.sessionId });
    expect(drillRes.totalQuestions).toBe(20);
    expect(drillRes.answeredCount).toBe(1);

    const hist = await listDrillingHistoryService(DEMO_USER_ID);
    expect(hist.items[0]?.sessionId).toBe(drillActive.sessionId);

    const fetched = await getDrillingResultService(drillActive.sessionId);
    expect(fetched.obtainedScore).toBe(drillRes.obtainedScore);

    // Verifikasi handler HTTP /api/packages & /api/drilling
    const callMock = async (
      fn: (rq: VercelRequest, rs: VercelResponse) => Promise<void> | void,
      method: string,
      query: Record<string, string>,
      body?: unknown
    ) => {
      let status = 200;
      let payload: unknown;
      const res = {
        setHeader() {
          return this;
        },
        status(code: number) {
          status = code;
          return this;
        },
        json(b: unknown) {
          payload = b;
          return this;
        },
        end() {
          return this;
        },
      } as unknown as VercelResponse;
      await fn({ method, query, body } as unknown as VercelRequest, res);
      return { status, payload };
    };

    const pkgHttp = await callMock(packagesHandler, 'GET', {});
    expect(pkgHttp.status).toBe(200);
    expect((pkgHttp.payload as { packages: unknown[] }).packages).toHaveLength(22);

    const drillHttp = await callMock(drillingHandler, 'GET', { action: 'meta' });
    expect(drillHttp.status).toBe(200);
    expect((drillHttp.payload as { totalQuestions: number }).totalQuestions).toBe(3052);

    // Setiap POST /api/drilling action=start berurutan menghasilkan komposisi acak non-berulang
    const httpStarts = [];
    for (let i = 0; i < 3; i += 1) {
      const resp = await callMock(drillingHandler, 'POST', {}, {
        action: 'start',
        selectedTopicSlugs: ['twk-nasionalisme', 'twk-integritas', 'twk-bela-negara'],
        questionCount: 10,
        timingMode: 'TOTAL',
        durationMinutes: 10,
        perQuestionSeconds: 50,
        shuffle: true,
      });
      expect(resp.status).toBe(200);
      httpStarts.push(resp.payload as { sessionId: string; questions: Array<{ id: string; topicSlug: string }> });
    }
    const allHttpIds = httpStarts.flatMap((s) => s.questions.map((q) => q.id));
    expect(new Set(allHttpIds).size).toBe(30);
    expect(new Set(httpStarts.map((s) => s.sessionId)).size).toBe(3);
    for (const s of httpStarts) {
      const topicSet = new Set(s.questions.map((q) => q.topicSlug));
      expect(topicSet.has('twk-nasionalisme')).toBe(true);
      expect(topicSet.has('twk-integritas')).toBe(true);
      expect(topicSet.has('twk-bela-negara')).toBe(true);
    }
  });

  it('SupabaseEdgeRepository memanggil Edge Function dengan Bearer token dan hasPersistentApi menerima mode supabase', async () => {
    const prevFetch = globalThis.fetch;
    const prevWindow = (globalThis as { window?: unknown }).window;

    try {
      (globalThis as unknown as { window?: unknown }).window = {
        location: { hostname: 'sahabat-cpns.vercel.app' },
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
      };
      resetApiClientCacheForTests();

      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/health') {
          return new Response(
            JSON.stringify({ status: 'ok', databaseMode: 'supabase', cacheBackend: 'memory' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as unknown as typeof fetch;

      expect(await hasPersistentApi()).toBe(true);

      const repoFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { action: string };
        expect(String(url)).toBe(
          'https://fbbtgnelwzfrlqkgrfnx.supabase.co/functions/v1/sahabat-cpns-api'
        );
        expect((init?.headers as Record<string, string>)?.Authorization).toBe(
          'Bearer test-anon-jwt'
        );
        if (parsed.action === 'getRegulations') {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: 'reg-1',
                  fiscal_year: 2026,
                  track: 'UMUM',
                  label: 'Jalur Umum',
                  description: 'Reguler',
                  duration_minutes: 100,
                  total_questions: 110,
                  pg_twk: 65,
                  pg_tiu: 80,
                  pg_tkp: 166,
                  pg_total_min: null,
                  is_active: true,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      globalThis.fetch = repoFetch as unknown as typeof fetch;
      const edgeRepo = new SupabaseEdgeRepository(
        'https://fbbtgnelwzfrlqkgrfnx.supabase.co',
        'test-anon-jwt'
      );
      const regs = await edgeRepo.getRegulations(2026);
      expect(regs).toHaveLength(1);
      expect(regs[0]?.pgTwk).toBe(65);
    } finally {
      resetApiClientCacheForTests();
      globalThis.fetch = prevFetch;
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it('Autentikasi Portal HTTP (/api/auth): daftar, login, cookie sesi terverifikasi, isolasi akun, 403/401, dan logout', async () => {
    const runHttp = async (
      handler: (rq: VercelRequest, rs: VercelResponse) => Promise<void> | void,
      input: {
        method: string;
        url?: string;
        query?: Record<string, string>;
        body?: unknown;
        cookie?: string;
      }
    ) => {
      const headers = new Map<string, string>();
      let status = 200;
      let payload: unknown;
      const res = {
        setHeader(k: string, v: string | string[]) {
          headers.set(k.toLowerCase(), Array.isArray(v) ? v.join('; ') : v);
          return res;
        },
        status(code: number) {
          status = code;
          return res;
        },
        json(b: unknown) {
          payload = b;
          return res;
        },
        end() {
          return res;
        },
      } as unknown as VercelResponse;

      await handler(
        {
          method: input.method,
          url: input.url ?? '/api/auth',
          headers: input.cookie ? { cookie: input.cookie } : {},
          query: input.query ?? {},
          body: input.body,
        } as unknown as VercelRequest,
        res
      );

      const rawSetCookie = headers.get('set-cookie') ?? '';
      const cookiePair = rawSetCookie.split(';')[0] ?? '';
      return { status, payload, setCookie: rawSetCookie, cookiePair };
    };

    // 1. Belum login -> authenticated: false
    const anonCheck = await runHttp(profileTrackHandler, {
      method: 'GET',
      query: { action: 'session' },
    });
    expect(anonCheck.status).toBe(200);
    expect((anonCheck.payload as { authenticated: boolean }).authenticated).toBe(false);

    // 2. Daftar User A -> 201 + cookie HttpOnly
    const regA = await runHttp(profileTrackHandler, {
      method: 'POST',
      body: {
        action: 'register',
        fullName: 'Siti Rahmawati',
        email: 'siti.asn@example.id',
        password: 'PasswordKuat2026!',
      },
    });
    expect(regA.status).toBe(201);
    expect(regA.setCookie).toContain('HttpOnly');
    expect(regA.cookiePair).toContain('sc_session=');
    const cookieA = regA.cookiePair;

    // 3. Email duplikat -> 409 CONFLICT
    const dupA = await runHttp(profileTrackHandler, {
      method: 'POST',
      body: {
        action: 'register',
        fullName: 'Siti Lain',
        email: 'SITI.ASN@example.id',
        password: 'PasswordKuat2026!',
      },
    });
    expect(dupA.status).toBe(409);

    // 4. Password salah -> 401 UNAUTHORIZED
    const badLogin = await runHttp(profileTrackHandler, {
      method: 'POST',
      body: {
        action: 'login',
        email: 'siti.asn@example.id',
        password: 'SalahPassword',
      },
    });
    expect(badLogin.status).toBe(401);

    // 5. Login valid User A & mulai + kumpulkan Tryout sebagai User A
    const loginA = await runHttp(profileTrackHandler, {
      method: 'POST',
      body: {
        action: 'login',
        email: 'siti.asn@example.id',
        password: 'PasswordKuat2026!',
      },
    });
    expect(loginA.status).toBe(200);
    const startA = await runHttp(examStartHandler, {
      method: 'POST',
      cookie: loginA.cookiePair,
      body: { packageId: DEFAULT_MANDIRI_PACKAGE_ID },
    });
    expect(startA.status).toBe(200);
    const attemptAId = (startA.payload as { attemptId: string }).attemptId;

    const submitA = await runHttp(examSubmitHandler, {
      method: 'POST',
      cookie: loginA.cookiePair,
      body: { attemptId: attemptAId },
    });
    expect(submitA.status).toBe(200);

    // 6. Demo login endpoint dinonaktifkan (400); User B terdaftar TIDAK boleh mengakses hasil User A -> 403 FORBIDDEN
    const demoDisabled = await runHttp(profileTrackHandler, {
      method: 'POST',
      body: { action: 'demo' },
    });
    expect(demoDisabled.status).toBe(400);

    const regB = await runHttp(profileTrackHandler, {
      method: 'POST',
      body: {
        action: 'register',
        fullName: 'Peserta Lain',
        username: 'pesertalain',
        phoneNumber: '+6281234567890',
        email: 'peserta.b@gmail.com',
        password: 'PasswordKuatB2026!',
      },
    });
    expect(regB.status).toBe(201);

    const stealAnalytics = await runHttp(analyticsHandler, {
      method: 'GET',
      url: `/api/analytics/${attemptAId}`,
      query: { attemptId: attemptAId, filter: 'ALL' },
      cookie: regB.cookiePair,
    });
    expect(stealAnalytics.status).toBe(403);

    // 7. Pada VERCEL=1 tanpa cookie sesi -> 401 UNAUTHORIZED
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    try {
      const blocked = await runHttp(examStartHandler, {
        method: 'POST',
        body: { packageId: DEFAULT_MANDIRI_PACKAGE_ID },
      });
      expect(blocked.status).toBe(401);
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }

    // 8. Logout menghapus cookie
    const out = await runHttp(profileTrackHandler, {
      method: 'POST',
      cookie: cookieA,
      body: { action: 'logout' },
    });
    expect(out.status).toBe(200);
    expect(out.setCookie).toContain('Max-Age=0');
  });

  it('Fallback lokal Auth Client mengisolasi akun Gmail A vs akun B tanpa tabrakan storage', async () => {
    const prevWindow = (globalThis as { window?: unknown }).window;
    const prevFetch = globalThis.fetch;
    const store = new Map<string, string>();
    const localStorageMock = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };

    try {
      (globalThis as unknown as { window?: unknown }).window = {
        location: { hostname: 'prayoga00.github.io' },
        localStorage: localStorageMock,
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
      };
      resetApiClientCacheForTests();
      resetAuthScopeForTests();

      const s0 = await fetchCurrentSession();
      expect(s0.authenticated).toBe(false);

      const regA = await registerAccount({
        fullName: 'Peserta Satu',
        username: 'pesertasatu',
        phoneNumber: '+6281234567890',
        email: 'peserta.satu@gmail.com',
        password: 'PasswordAman2026!',
      });
      expect(regA.user.fullName).toBe('Peserta Satu');
      expect(regA.user.username).toBe('pesertasatu');
      expect(regA.user.phoneNumber).toBe('+6281234567890');
      const attemptsA = await listAttempts();
      expect(attemptsA).toHaveLength(0);

      await logoutPortal();
      await expect(
        loginWithEmail({ email: 'peserta.satu@gmail.com', password: 'wrong' })
      ).rejects.toThrow();

      const regB = await registerAccount({
        fullName: 'Peserta Dua',
        email: 'peserta.dua@gmail.com',
        password: 'PasswordDua2026!',
      });
      expect(regB.user.id).not.toBe(regA.user.id);
      const sessB = await fetchCurrentSession();
      expect(sessB.authenticated).toBe(true);
      expect(sessB.user?.email).toBe('peserta.dua@gmail.com');
    } finally {
      resetAuthScopeForTests();
      resetApiClientCacheForTests();
      globalThis.fetch = prevFetch;
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it('TOTP RFC 6238 menghasilkan OTP 6 digit sinkron antara Node dan browser', async () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const fixedNow = 1_760_000_000_000;
    const nodeCode = generateTotpCode(secret, fixedNow);
    const browserCode = await generateTotpBrowser(secret, fixedNow);
    expect(nodeCode).toMatch(/^\d{6}$/);
    expect(browserCode).toBe(nodeCode);
    expect(verifyTotpCode(secret, nodeCode, fixedNow)).toBe(true);
    expect(await verifyTotpBrowser(secret, browserCode, fixedNow)).toBe(true);
    expect(verifyTotpCode(secret, '000000', fixedNow)).toBe(false);
  });

  it('Alur 2FA Authenticator TOTP & Google OAuth status memblokir endpoint privat sebelum OTP aal2 terverifikasi', async () => {
    const runAuthHttp = async (
      handler: (req: any, res: any) => Promise<void>,
      opts: {
        method?: string;
        body?: unknown;
        cookie?: string;
        query?: Record<string, string>;
      } = {}
    ) => {
      let status = 200;
      let body: unknown = null;
      const headersOut = new Map<string, string | string[]>();
      const req = {
        method: opts.method ?? 'GET',
        url: '/api/auth',
        query: opts.query ?? {},
        headers: opts.cookie ? { cookie: opts.cookie } : {},
        body: opts.body,
      };
      const res = {
        status(code: number) {
          status = code;
          return this;
        },
        setHeader(name: string, value: string | string[]) {
          headersOut.set(name.toLowerCase(), value);
        },
        getHeader(name: string) {
          return headersOut.get(name.toLowerCase());
        },
        json(payload: unknown) {
          body = payload;
          return this;
        },
        end(payload?: unknown) {
          if (payload !== undefined) body = payload;
          return this;
        },
      };
      await handler(req, res);
      const rawSetCookie = headersOut.get('set-cookie');
      const setCookie = Array.isArray(rawSetCookie)
        ? rawSetCookie.join('; ')
        : rawSetCookie ?? '';
      return { status, body, setCookie };
    };

    const oauthRes = await runAuthHttp(profileTrackHandler, {
      method: 'POST',
      body: {
        action: 'oauthGoogleUrl',
        redirectTo: 'https://sahabat-cpns.vercel.app/portal.html',
        codeChallenge: 'pkce-test-challenge-2026',
      },
    });
    expect(oauthRes.status).toBe(200);
    expect((oauthRes.body as { enabled: boolean }).enabled).toBe(false);

    const regRes = await runAuthHttp(profileTrackHandler, {
      method: 'POST',
      body: {
        action: 'register',
        fullName: 'Aulia Authenticator',
        email: 'aulia.totp@gmail.com',
        password: 'PasswordKuat2026!',
      },
    });
    expect(regRes.status).toBe(201);
    const cookieHeader = regRes.setCookie.split(';')[0] ?? '';

    const enrollRes = await runAuthHttp(profileTrackHandler, {
      method: 'POST',
      cookie: cookieHeader,
      body: { action: 'mfaEnroll', friendlyName: 'Authy Test' },
    });
    expect(enrollRes.status).toBe(200);
    const enrolled = enrollRes.body as {
      factorId: string;
      secret: string;
      qrCode: string;
      uri: string;
    };
    expect(enrolled.factorId).toBeTruthy();
    expect(enrolled.secret.length).toBeGreaterThanOrEqual(16);
    expect(enrolled.qrCode).toContain('data:image/');
    expect(enrolled.uri).toContain('otpauth://totp/');

    const badVerify = await runAuthHttp(profileTrackHandler, {
      method: 'POST',
      cookie: cookieHeader,
      body: {
        action: 'mfaVerify',
        factorId: enrolled.factorId,
        code: '000000',
      },
    });
    expect(badVerify.status).toBe(401);

    const validOtp1 = generateTotpCode(enrolled.secret);
    const goodVerify = await runAuthHttp(profileTrackHandler, {
      method: 'POST',
      cookie: cookieHeader,
      body: {
        action: 'mfaVerify',
        factorId: enrolled.factorId,
        code: validOtp1,
      },
    });
    expect(goodVerify.status).toBe(200);
    expect((goodVerify.body as { aal?: string }).aal).toBe('aal2');
    const aal2Cookie = goodVerify.setCookie.split(';')[0] ?? '';

    await runAuthHttp(profileTrackHandler, {
      method: 'POST',
      cookie: aal2Cookie,
      body: { action: 'logout' },
    });

    const loginRes = await runAuthHttp(profileTrackHandler, {
      method: 'POST',
      body: {
        action: 'login',
        email: 'aulia.totp@gmail.com',
        password: 'PasswordKuat2026!',
      },
    });
    expect(loginRes.status).toBe(200);
    const loginBody = loginRes.body as {
      authenticated: boolean;
      mfaRequired?: boolean;
      mfaFactorId?: string;
    };
    expect(loginBody.authenticated).toBe(false);
    expect(loginBody.mfaRequired).toBe(true);
    const pendingCookie = loginRes.setCookie.split(';')[0] ?? '';

    const blockedSession = await runAuthHttp(profileTrackHandler, {
      method: 'GET',
      query: { action: 'session' },
      cookie: pendingCookie,
    });
    expect(blockedSession.status).toBe(200);
    expect(
      (blockedSession.body as { authenticated: boolean; mfaRequired?: boolean })
        .authenticated
    ).toBe(false);
    expect(
      (blockedSession.body as { mfaRequired?: boolean }).mfaRequired
    ).toBe(true);

    const blockedExamStart = await runAuthHttp(examStartHandler, {
      method: 'POST',
      cookie: pendingCookie,
      body: { packageId: DEFAULT_MANDIRI_PACKAGE_ID },
    });
    expect(blockedExamStart.status).toBe(401);

    const validOtp2 = generateTotpCode(enrolled.secret);
    const secondVerify = await runAuthHttp(profileTrackHandler, {
      method: 'POST',
      cookie: pendingCookie,
      body: {
        action: 'mfaVerify',
        factorId: loginBody.mfaFactorId,
        code: validOtp2,
      },
    });
    expect(secondVerify.status).toBe(200);
    const unlockedCookie = secondVerify.setCookie.split(';')[0] ?? '';

    const allowedExamStart = await runAuthHttp(examStartHandler, {
      method: 'POST',
      cookie: unlockedCookie,
      body: { packageId: DEFAULT_MANDIRI_PACKAGE_ID },
    });
    expect(allowedExamStart.status).toBe(200);

    const unenrollRes = await runAuthHttp(profileTrackHandler, {
      method: 'POST',
      cookie: unlockedCookie,
      body: {
        action: 'mfaUnenroll',
        factorId: enrolled.factorId,
      },
    });
    expect(unenrollRes.status).toBe(200);
    expect((unenrollRes.body as { enabled: boolean }).enabled).toBe(false);
  });
});
