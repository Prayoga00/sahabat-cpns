import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { MarkdownContent } from "../src/app/components/MarkdownContent.js";
import {
  DRILLING_DURATIONS,
  estimateCategoryDistribution,
  getActiveDrillingSession,
  getDrillingCurriculumMeta,
  getDrillingResult,
  getTopicQuestionCountMap,
  listDrillingHistory,
  startDrillingSession,
  submitDrillingSession,
} from "../src/app/lib/drilling-client.js";
import {
  ALL_TIU_DRIVE_QUESTIONS,
  ALL_TKP_DRIVE_QUESTIONS,
  ALL_TWK_DRIVE_QUESTIONS,
  SEED_MATERIALS,
} from "../src/data/seed-data.js";
import { TWK_CAMPURAN_QUESTIONS } from "../src/data/twk-campuran-questions.js";
import { TWK_TYPED_DRILLING_QUESTIONS } from "../src/data/twk-drilling-questions.js";

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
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
  (globalThis as unknown as { window?: { localStorage: Storage } }).window = {
    localStorage: mockStorage as unknown as Storage,
  };
}

describe("Drilling Soal TWK, TIU & TKP (10, 20, 30, 40 Menit)", () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it("menyediakan pilihan waktu 10, 20, 30, dan 40 menit serta 3 kategori TWK/TIU/TKP lengkap", () => {
    expect(Array.from(DRILLING_DURATIONS)).toEqual([10, 20, 30, 40]);

    const meta = getDrillingCurriculumMeta();
    expect(meta.map((m) => m.category)).toEqual(["TWK", "TIU", "TKP"]);
    expect(meta[0]?.questionCount).toBe(760);
    expect(meta[1]?.questionCount).toBe(1852);
    expect(meta[2]?.questionCount).toBe(440);

    const topicCounts = getTopicQuestionCountMap();
    expect(topicCounts["twk-nasionalisme"]).toBe(102);
    expect(topicCounts["twk-integritas"]).toBe(122);
    expect(topicCounts["twk-bela-negara"]).toBe(180);
    expect(topicCounts["twk-empat-konsensus"]).toBe(134);
    expect(topicCounts["twk-bahasa-indonesia"]).toBe(102);
    expect(topicCounts["twk-uud-1945-amandemen"]).toBe(73);
    expect(topicCounts["twk-tata-negara-hubungan-internasional"]).toBe(25);
    expect(topicCounts["twk-checks-and-balances"]).toBe(22);

    // Validasi 12 sub-topik TIU (Verbal 515 + Numerik 1.145 + Figural 192 = 1.852 soal)
    expect(topicCounts["tiu-verbal-analitis"]).toBe(145);
    expect(topicCounts["tiu-verbal-induktif"]).toBe(170);
    expect(topicCounts["tiu-verbal-silogisme"]).toBe(200);
    expect(topicCounts["tiu-numerik-berhitung-deret"]).toBe(390);
    expect(topicCounts["tiu-numerik-hitung-cepat"]).toBe(230);
    expect(topicCounts["tiu-numerik-kecukupan-data"]).toBe(120);
    expect(topicCounts["tiu-numerik-soal-cerita"]).toBe(80);
    expect(topicCounts["tiu-numerik-perbandingan"]).toBe(125);
    expect(topicCounts["tiu-numerik-taksiran"]).toBe(200);
    expect(topicCounts["tiu-figural-serial-analogi"]).toBe(140);
    expect(topicCounts["tiu-figural-matriks"]).toBe(12);
    expect(topicCounts["tiu-figural-serial"]).toBe(40);

    // Validasi 6 sub-topik TKP (360 per aspek + 80 Campuran = 440 soal)
    expect(topicCounts["tkp-pelayanan-publik"]).toBe(76);
    expect(topicCounts["tkp-jejaring-kerja"]).toBe(72);
    expect(topicCounts["tkp-sosial-budaya"]).toBe(72);
    expect(topicCounts["tkp-adaptasi-tik"]).toBe(72);
    expect(topicCounts["tkp-profesionalisme"]).toBe(76);
    expect(topicCounts["tkp-anti-radikalisme"]).toBe(72);

    // Validasi integritas seluruh 760 soal TWK Google Drive (380 Typed + 380 Campuran)
    expect(TWK_TYPED_DRILLING_QUESTIONS).toHaveLength(380);
    expect(TWK_CAMPURAN_QUESTIONS).toHaveLength(380);
    expect(ALL_TWK_DRIVE_QUESTIONS).toHaveLength(760);
    for (const q of ALL_TWK_DRIVE_QUESTIONS) {
      expect(q.options).toHaveLength(5);
      expect(q.options.map((o) => o.optionKey)).toEqual(["A", "B", "C", "D", "E"]);
      expect(q.options.filter((o) => o.isCorrect && o.scoreWeight === 5)).toHaveLength(1);
      expect(q.explanationMarkdown.trim().length).toBeGreaterThan(20);
    }

    // Validasi integritas seluruh 1.852 soal TIU Google Drive & 12 Modul Materi TIU
    expect(ALL_TIU_DRIVE_QUESTIONS).toHaveLength(1852);
    const tiuMaterials = SEED_MATERIALS.filter((m) => m.category === "TIU");
    expect(tiuMaterials).toHaveLength(12);
    expect(
      tiuMaterials.every((m) => !m.contentMarkdown.includes("## Ringkasan Materi"))
    ).toBe(true);

    let figuralWithImg = 0;
    for (const q of ALL_TIU_DRIVE_QUESTIONS) {
      expect(q.options).toHaveLength(5);
      expect(q.options.map((o) => o.optionKey)).toEqual(["A", "B", "C", "D", "E"]);
      expect(q.options.filter((o) => o.isCorrect && o.scoreWeight === 5)).toHaveLength(1);
      expect(q.explanationMarkdown.trim().length).toBeGreaterThan(15);
      if (q.topicSlug.startsWith("tiu-figural-")) {
        expect(q.imageUrl).toBeTruthy();
        figuralWithImg++;
      }
    }
    expect(figuralWithImg).toBe(192);

    // Validasi integritas seluruh 440 soal TKP Google Drive & 6 Modul Materi TKP
    expect(ALL_TKP_DRIVE_QUESTIONS).toHaveLength(440);
    const tkpMaterials = SEED_MATERIALS.filter((m) => m.category === "TKP");
    expect(tkpMaterials).toHaveLength(6);
    expect(
      tkpMaterials.every(
        (m) =>
          m.estimatedReadMinutes === 15 &&
          !m.contentMarkdown.includes("## Ringkasan Materi") &&
          m.contentMarkdown.includes("## Cara Memakai Modul Ini") &&
          m.contentMarkdown.includes("## Apa yang Diuji") &&
          m.contentMarkdown.includes("Tangga Skor") &&
          m.contentMarkdown.includes("Pola Opsi Skor 5") &&
          m.contentMarkdown.includes("## Sumber") &&
          m.cheatsheetMarkdown.includes("## Cara Membaca Soal TKP")
      )
    ).toBe(true);

    const expectedLinkCount: Record<string, number> = {
      "tkp-pelayanan-publik": 5,
      "tkp-jejaring-kerja": 5,
      "tkp-sosial-budaya": 5,
      "tkp-adaptasi-tik": 5,
      "tkp-profesionalisme": 5,
      "tkp-anti-radikalisme": 7,
    };

    for (const mat of tkpMaterials) {
      const contentHtml = renderToStaticMarkup(
        createElement(MarkdownContent, { markdown: mat.contentMarkdown })
      );
      const cheatHtml = renderToStaticMarkup(
        createElement(MarkdownContent, { markdown: mat.cheatsheetMarkdown })
      );
      const fullHtml = `${contentHtml}\n${cheatHtml}`;

      expect(fullHtml).not.toContain("**");
      expect(fullHtml).not.toContain("●");
      expect(fullHtml).not.toContain("SAHATU");
      expect(fullHtml).not.toMatch(/\]\(https?:/);
      expect(fullHtml).not.toMatch(/<td[^>]*>\s*<\/td>/);

      const anchorMatches = contentHtml.match(/<a\b[^>]*rel="noopener noreferrer"[^>]*>/g) ?? [];
      expect(anchorMatches).toHaveLength(expectedLinkCount[mat.topicSlug]!);
    }

    const prof = tkpMaterials.find((m) => m.topicSlug === "tkp-profesionalisme")!;
    const profCheatHtml = renderToStaticMarkup(
      createElement(MarkdownContent, { markdown: prof.cheatsheetMarkdown })
    );
    const profTbodyMatch = profCheatHtml.match(/<tbody[\s\S]*?<\/tbody>/);
    expect(profTbodyMatch?.[0]?.match(/<tr\b/g)).toHaveLength(9);
    expect(profCheatHtml).toContain("dinas untuk pribadi, atau menyalahkan orang lain");

    const tik = tkpMaterials.find((m) => m.topicSlug === "tkp-adaptasi-tik")!;
    const tikHtml = renderToStaticMarkup(
      createElement(MarkdownContent, { markdown: tik.contentMarkdown })
    );
    expect(tikHtml).toContain("Bertanya di grup obrolan atau memperbaiki sendiri tanpa izin belum termasuk.");
    expect(tikHtml).toContain("<span>ransomware</span></strong><span>,");
    expect(tikHtml).toContain("<span>data pribadi</span></strong><span> yang");
    expect(tikHtml).toContain("<span>Tanda tangan elektronik</span></strong><span> yang");
    expect(tikHtml).toContain("Membuka tautan atau file mencurigakan");
    expect(tikHtml.match(/<ol\b/g)).toHaveLength(1);
    expect(tikHtml.match(/<ul\b/g)).toHaveLength(1);

    const ar = tkpMaterials.find((m) => m.topicSlug === "tkp-anti-radikalisme")!;
    const arHtml = renderToStaticMarkup(
      createElement(MarkdownContent, {
        markdown: `${ar.contentMarkdown}\n\n${ar.cheatsheetMarkdown}`,
      })
    );
    expect(arHtml).toContain("ikut-ikutan");
    expect(arHtml).toContain("Beberapa warga mulai mengajak berjaga sambil membawa senjata tajam.");
    expect(arHtml).toContain("<span>Skor</span></strong></th>");
    expect(arHtml).toContain("<span>Ciri opsi</span></strong></th>");

    const jk = tkpMaterials.find((m) => m.topicSlug === "tkp-jejaring-kerja")!;
    const jkHtml = renderToStaticMarkup(
      createElement(MarkdownContent, { markdown: jk.contentMarkdown })
    );
    expect(jkHtml).toContain("sendiri-sendiri");
    expect(jkHtml).toContain("UU 27/2022 tentang Pelindungan Data Pribadi");
    expect(jkHtml).toContain("tak berlomba bikin aplikasi</span></a>");

    for (const q of ALL_TKP_DRIVE_QUESTIONS) {
      expect(q.category).toBe("TKP");
      expect(q.options).toHaveLength(5);
      expect(q.options.map((o) => o.optionKey)).toEqual(["A", "B", "C", "D", "E"]);
      expect(
        q.options.map((o) => o.scoreWeight).slice().sort((a, b) => a - b)
      ).toEqual([1, 2, 3, 4, 5]);
      expect(
        q.options.filter((o) => o.isCorrect && o.scoreWeight === 5)
      ).toHaveLength(1);
      expect(q.options.every((o) => (o.rationale ?? "").trim().length > 4)).toBe(
        true
      );
      expect(q.explanationMarkdown.trim().length).toBeGreaterThan(30);
    }
  });

  it("mengalokasikan soal sesuai kategori terpilih dan menjaga Zero Key Exposure saat sesi berjalan", () => {
    const meta = getDrillingCurriculumMeta();
    const tiuSlugs =
      meta.find((m) => m.category === "TIU")?.topics.map((t) => t.slug) ?? [];

    const alloc = estimateCategoryDistribution(tiuSlugs, 20);
    expect(alloc).toHaveLength(1);
    expect(alloc[0]?.category).toBe("TIU");
    expect(alloc[0]?.count).toBe(20);
    expect(alloc[0]?.percent).toBe(100);

    for (const mins of DRILLING_DURATIONS) {
      const session = startDrillingSession({
        selectedTopicSlugs: tiuSlugs,
        questionCount: 10,
        timingMode: "TOTAL",
        durationMinutes: mins,
        perQuestionSeconds: 50,
        shuffle: false,
      });

      expect(session.durationMinutes).toBe(mins);
      expect(session.questions).toHaveLength(10);
      expect(session.questions.every((q) => q.category === "TIU")).toBe(true);

      const firstQ = session.questions[0] as unknown as Record<string, unknown>;
      expect(firstQ.explanationMarkdown).toBeUndefined();
      const firstOpt = session.questions[0]!.options[0] as unknown as Record<
        string,
        unknown
      >;
      expect(firstOpt.isCorrect).toBeUndefined();
      expect(firstOpt.scoreWeight).toBeUndefined();
    }
  });

  it("mengoreksi jawaban TWK/TIU (+5/0) & TKP (bobot 5 ke 1) lalu menyimpan ke riwayat drilling", () => {
    const meta = getDrillingCurriculumMeta();
    const tkpSlugs =
      meta.find((m) => m.category === "TKP")?.topics.map((t) => t.slug) ?? [];

    const active = startDrillingSession({
      selectedTopicSlugs: tkpSlugs,
      questionCount: 5,
      timingMode: "TOTAL",
      durationMinutes: 10,
      perQuestionSeconds: 50,
      shuffle: false,
    });

    expect(getActiveDrillingSession()?.sessionId).toBe(active.sessionId);

    const result = submitDrillingSession(
      active.sessionId,
      active.questions.map((q) => ({
        questionId: q.id,
        questionNumber: q.questionNumber,
        option: "A",
        isDoubtful: false,
        timeSpentSec: 32,
      }))
    );

    expect(result.status).toBe("SUBMITTED");
    expect(result.totalQuestions).toBe(5);
    expect(result.maxScore).toBe(25);
    expect(result.obtainedScore).toBeGreaterThan(0);
    expect(result.answers[0]?.options.map((o) => o.scoreWeight)).toEqual([
      5, 4, 3, 2, 1,
    ]);

    expect(getActiveDrillingSession()).toBeNull();
    expect(listDrillingHistory()[0]?.sessionId).toBe(active.sessionId);
    expect(getDrillingResult(active.sessionId)?.obtainedScore).toBe(
      result.obtainedScore
    );
  });

  it("mengambil soal TWK sesuai tipe terpilih (mis. Nasionalisme & Integritas) secara merata dan mengoreksi dengan pembahasan lengkap", () => {
    const session = startDrillingSession({
      selectedTopicSlugs: ["twk-nasionalisme", "twk-integritas"],
      questionCount: 20,
      timingMode: "TOTAL",
      durationMinutes: 20,
      perQuestionSeconds: 50,
      shuffle: false,
    });

    expect(session.questions).toHaveLength(20);
    expect(
      session.questions.every(
        (q) => q.topicSlug === "twk-nasionalisme" || q.topicSlug === "twk-integritas"
      )
    ).toBe(true);
    expect(
      session.questions.filter((q) => q.topicSlug === "twk-nasionalisme")
        .length
    ).toBe(9);
    expect(
      session.questions.filter((q) => q.topicSlug === "twk-integritas").length
    ).toBe(11);

    const res = submitDrillingSession(
      session.sessionId,
      session.questions.map((q) => ({
        questionId: q.id,
        questionNumber: q.questionNumber,
        option: "A",
        isDoubtful: false,
        timeSpentSec: 25,
      }))
    );

    expect(res.totalQuestions).toBe(20);
    expect(res.maxScore).toBe(100);
    expect(res.answers[0]?.explanationMarkdown.length).toBeGreaterThan(20);
    expect(res.answers[0]?.options.every((o) => Boolean(o.rationale))).toBe(true);
  });

  it("menyertakan imageUrl soal Figural saat sesi drilling berjalan dan di hasil review tanpa membocorkan kunci", () => {
    const session = startDrillingSession({
      selectedTopicSlugs: ["tiu-figural-serial-analogi"],
      questionCount: 5,
      timingMode: "TOTAL",
      durationMinutes: 10,
      perQuestionSeconds: 50,
      shuffle: false,
    });

    expect(session.questions).toHaveLength(5);
    expect(session.questions.every((q) => Boolean(q.imageUrl))).toBe(true);
    const rawQ = session.questions[0] as unknown as Record<string, unknown>;
    expect(rawQ.explanationMarkdown).toBeUndefined();

    const result = submitDrillingSession(
      session.sessionId,
      session.questions.map((q) => ({
        questionId: q.id,
        questionNumber: q.questionNumber,
        option: "A",
        isDoubtful: false,
        timeSpentSec: 30,
      }))
    );

    expect(result.answers.every((a) => Boolean(a.imageUrl))).toBe(true);
  });

  it("mengacak soal merata tiap tipe soal dan tidak mengulang soal antar klik mulai test hingga bank habis", () => {
    // tiu-figural-matriks (12 soal) + twk-checks-and-balances (22 soal) = 34 soal total
    const config = {
      selectedTopicSlugs: ["tiu-figural-matriks", "twk-checks-and-balances"],
      questionCount: 10,
      timingMode: "TOTAL" as const,
      durationMinutes: 20 as const,
      perQuestionSeconds: 50,
      shuffle: true,
    };

    const run1 = startDrillingSession(config);
    const run2 = startDrillingSession(config);
    const run3 = startDrillingSession(config);
    const run4 = startDrillingSession(config);

    const ids1 = new Set(run1.questions.map((q) => q.id));
    const ids2 = new Set(run2.questions.map((q) => q.id));
    const ids3 = new Set(run3.questions.map((q) => q.id));
    const ids4 = new Set(run4.questions.map((q) => q.id));

    expect(new Set([run1.sessionId, run2.sessionId, run3.sessionId, run4.sessionId]).size).toBe(4);

    // 3 klik berturut-turut (30 soal dari pool 34) harus bebas duplikasi 100%
    expect([...ids1].filter((id) => ids2.has(id))).toHaveLength(0);
    expect([...ids1].filter((id) => ids3.has(id))).toHaveLength(0);
    expect([...ids2].filter((id) => ids3.has(id))).toHaveLength(0);

    const combined3Runs = new Set([...ids1, ...ids2, ...ids3]);
    expect(combined3Runs.size).toBe(30);

    // Setiap run wajib mencakup seluruh tipe soal terpilih (>= 1 tiap topik)
    for (const session of [run1, run2, run3]) {
      const countsBySlug = new Map<string, number>();
      for (const q of session.questions) {
        countsBySlug.set(q.topicSlug, (countsBySlug.get(q.topicSlug) ?? 0) + 1);
      }
      expect(countsBySlug.get("tiu-figural-matriks") ?? 0).toBeGreaterThanOrEqual(1);
      expect(countsBySlug.get("twk-checks-and-balances") ?? 0).toBeGreaterThanOrEqual(1);
    }

    // Run 4 harus mengambil semua 4 soal yang tersisa + menghindari soal dari Run 3 (sesi tepat sebelumnya)
    const unseenInRun4 = [...ids4].filter((id) => !combined3Runs.has(id));
    expect(unseenInRun4).toHaveLength(4);
    expect([...ids4].filter((id) => ids3.has(id))).toHaveLength(0);
    expect(run4.questions[0]?.id).not.toBe(run3.questions[0]?.id);
  });

  it("merotasi sub-tipe di dalam satu topik TWK dan tidak mengulang soal antar sesi", () => {
    const config = {
      selectedTopicSlugs: ["twk-bela-negara"],
      questionCount: 10,
      timingMode: "TOTAL" as const,
      durationMinutes: 10 as const,
      perQuestionSeconds: 50,
      shuffle: true,
    };

    const s1 = startDrillingSession(config);
    const s2 = startDrillingSession(config);

    const ids1 = new Set(s1.questions.map((q) => q.id));
    const ids2 = new Set(s2.questions.map((q) => q.id));
    expect([...ids1].filter((id) => ids2.has(id))).toHaveLength(0);

    const subGroups = new Set(
      s1.questions.map((q) => q.subTopicTag.replace(/_?\d*(_no_\d+.*|_p\d+.*)$/, ""))
    );
    expect(subGroups.size).toBeGreaterThan(1);
  });

  it("memastikan seluruh topik, materi, soal, opsi, dan pembahasan TWK menggunakan bahasa Indonesia tanpa istilah Inggris tersisa", () => {
    const meta = getDrillingCurriculumMeta();
    const twkMeta = meta.find((m) => m.category === "TWK");
    expect(twkMeta?.topics.map((t) => t.name)).toContain(
      "Saling Mengawasi dan Mengimbangi"
    );
    expect(twkMeta?.topics.map((t) => t.name)).not.toContain(
      "Checks and Balances"
    );

    const twkMaterials = SEED_MATERIALS.filter((m) => m.category === "TWK");
    const forbiddenTwkEnglish =
      /\b(checks and balances|checks & balances|judicial review|state-oriented|national resilience|national power|twin tolerations|religious nation state|separation\/privatization|coopetition|free fight liberalism|the limited state|rule of law|archipelagic state|imagined community|negative legislator|right to life|non-derogable|open legal policy|due process of law|no viral, no justice|good jobs|legal standing|fair trial|presumption of innocence|trickle-down|at cost|mark-up|no immunity|core values|vote getter|effective occupation|sustainable development goals|world athletics|athletics integrity unit|mr\. clean|the outlaw|taken for granted|clean & good governance|college tribalism|abuse of power|fourth estate)\b/i;

    for (const mat of twkMaterials) {
      expect(mat.title).not.toMatch(forbiddenTwkEnglish);
      expect(mat.summary).not.toMatch(forbiddenTwkEnglish);
      expect(mat.contentMarkdown).not.toMatch(forbiddenTwkEnglish);
      expect(mat.cheatsheetMarkdown).not.toMatch(forbiddenTwkEnglish);
    }

    for (const q of ALL_TWK_DRIVE_QUESTIONS) {
      expect(q.topicName).not.toMatch(forbiddenTwkEnglish);
      expect(q.questionText).not.toMatch(forbiddenTwkEnglish);
      expect(q.explanationMarkdown).not.toMatch(forbiddenTwkEnglish);
      for (const opt of q.options) {
        expect(opt.optionText).not.toMatch(forbiddenTwkEnglish);
        expect(opt.rationale ?? "").not.toMatch(forbiddenTwkEnglish);
      }
    }
  });
});
