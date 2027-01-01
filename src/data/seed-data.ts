import type {
  ApplicantTrack,
  BundleSeriesId,
  ExamPackageRecord,
  ExamRegulationRecord,
  FormationRecord,
  LearningMaterialRecord,
  LearningTopicRecord,
  PinnedFormationRecord,
  QuestionRecord,
  UserProfileRecord,
} from '../types/domain.js';
import { TKP_CURRICULUM_MATERIALS } from './tkp-drive-materials.js';
import { TIU_CURRICULUM_MATERIALS } from './tiu-drive-materials.js';
import { TWK_CURRICULUM_MATERIALS } from './twk-drive-materials.js';
import { ALL_TKP_DRIVE_QUESTIONS } from './tkp-drilling-questions.js';
import { ALL_TIU_DRIVE_QUESTIONS } from './tiu-drilling-questions.js';
import { TWK_TYPED_DRILLING_QUESTIONS } from './twk-drilling-questions.js';
import { TWK_CAMPURAN_QUESTIONS } from './twk-campuran-questions.js';

/**
 * Helper deterministik menghasilkan UUIDv7-valid-shape untuk data seed lokal & DB.
 */
function seedUuid(group: string, index: number): string {
  const g = group.padStart(4, '0').slice(0, 4);
  const n = index.toString(16).padStart(12, '0');
  return `019488a0-${g}-7000-8000-${n}`;
}

export const DEMO_USER_ID = seedUuid('0001', 1);
export const DEFAULT_MANDIRI_PACKAGE_ID = seedUuid('0005', 1);
export const DEFAULT_AKBAR_PACKAGE_ID = seedUuid('0005', 2);

export const SEED_USERS: UserProfileRecord[] = [
  {
    id: DEMO_USER_ID,
    email: 'calon.asn2026@sahabatcpns.id',
    fullName: 'Raka Pratama',
    selectedTrack: 'UMUM',
    educationLevel: 'D4_S1',
    major: 'S-1 Teknik Informatika',
    onboardingCompleted: true,
  },
];

/**
 * Baseline default passing grade & durasi yang dapat diperbarui admin pada tabel
 * `exam_regulations` tanpa mengubah kode aplikasi (Epic 1).
 */
export const SEED_REGULATIONS: ExamRegulationRecord[] = [
  {
    id: seedUuid('0002', 1),
    fiscalYear: 2026,
    track: 'UMUM',
    label: 'Jalur Umum (Reguler)',
    description:
      'Pelamar formasi umum. Durasi standar 100 menit dengan validasi passing grade per subtes TWK, TIU, dan TKP.',
    durationMinutes: 100,
    totalQuestions: 110,
    pgTwk: 65,
    pgTiu: 80,
    pgTkp: 166,
    pgTotalMin: null,
    isActive: true,
  },
  {
    id: seedUuid('0002', 2),
    fiscalYear: 2026,
    track: 'CUM_LAUDE',
    label: 'Jalur Khusus Cum Laude / Lulusan Terbaik',
    description:
      'Pelamar lulusan terbaik berpredikat Dengan Pujian. Mengacu ambang batas minimal TIU dan nilai kumulatif SKD.',
    durationMinutes: 100,
    totalQuestions: 110,
    pgTwk: null,
    pgTiu: 85,
    pgTkp: null,
    pgTotalMin: 311,
    isActive: true,
  },
  {
    id: seedUuid('0002', 3),
    fiscalYear: 2026,
    track: 'DIASPORA',
    label: 'Jalur Khusus Diaspora',
    description:
      'Warga Negara Indonesia yang berkarya/studi di luar negeri. Mengacu ambang batas minimal TIU dan nilai kumulatif SKD.',
    durationMinutes: 100,
    totalQuestions: 110,
    pgTwk: null,
    pgTiu: 85,
    pgTkp: null,
    pgTotalMin: 311,
    isActive: true,
  },
  {
    id: seedUuid('0002', 4),
    fiscalYear: 2026,
    track: 'DISABILITY_GENERAL',
    label: 'Jalur Penyandang Disabilitas (Non-Netra)',
    description:
      'Pelamar kebutuhan khusus penyandang disabilitas selain sensorik netra. Durasi ujian 100 menit.',
    durationMinutes: 100,
    totalQuestions: 110,
    pgTwk: null,
    pgTiu: 60,
    pgTkp: null,
    pgTotalMin: 286,
    isActive: true,
  },
  {
    id: seedUuid('0002', 5),
    fiscalYear: 2026,
    track: 'DISABILITY_NETRA',
    label: 'Jalur Penyandang Disabilitas Sensorik Netra',
    description:
      'Pelamar disabilitas sensorik netra dengan penyesuaian waktu khusus 130 menit serta dukungan pembaca layar aksesibel.',
    durationMinutes: 130,
    totalQuestions: 110,
    pgTwk: null,
    pgTiu: 60,
    pgTkp: null,
    pgTotalMin: 286,
    isActive: true,
  },
  {
    id: seedUuid('0002', 6),
    fiscalYear: 2026,
    track: 'PUTRA_PAPUA_DAERAH_TERTINGGAL',
    label: 'Jalur Putra/Putri Papua & Daerah Tertinggal',
    description:
      'Pelamar afirmasi wilayah Papua dan daerah tertinggal. Durasi ujian 100 menit dengan ambang batas afirmasi.',
    durationMinutes: 100,
    totalQuestions: 110,
    pgTwk: null,
    pgTiu: 60,
    pgTkp: null,
    pgTotalMin: 286,
    isActive: true,
  },
];

export const SEED_TOPICS: LearningTopicRecord[] = [
  // TWK (5 topik)
  {
    id: seedUuid('0003', 1),
    category: 'TWK',
    slug: 'twk-nasionalisme',
    name: 'Nasionalisme',
    parentGroup: 'Tes Wawasan Kebangsaan',
    description: 'Implementasi semangat kebangsaan dalam konteks pelayanan publik.',
    sortOrder: 1,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 2),
    category: 'TWK',
    slug: 'twk-integritas',
    name: 'Integritas',
    parentGroup: 'Tes Wawasan Kebangsaan',
    description: 'Kejujuran, konsistensi nilai, dan pencegahan tindak pidana korupsi.',
    sortOrder: 2,
    is2026Priority: true,
  },
  {
    id: seedUuid('0003', 3),
    category: 'TWK',
    slug: 'twk-bela-negara',
    name: 'Bela Negara',
    parentGroup: 'Tes Wawasan Kebangsaan',
    description: 'Kesadaran menjaga kedaulatan dan ketahanan nasional berbasis studi kasus.',
    sortOrder: 3,
    is2026Priority: true,
  },
  {
    id: seedUuid('0003', 4),
    category: 'TWK',
    slug: 'twk-empat-konsensus',
    name: 'Empat Konsensus Kebangsaan',
    parentGroup: 'Tes Wawasan Kebangsaan',
    description: 'Pancasila, UUD NRI 1945, NKRI, dan Bhinneka Tunggal Ika.',
    sortOrder: 4,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 5),
    category: 'TWK',
    slug: 'twk-bahasa-indonesia',
    name: 'Bahasa Indonesia (EYD V)',
    parentGroup: 'Tes Wawasan Kebangsaan',
    description: 'Ejaan yang Disempurnakan (EYD V), kalimat efektif, penalaran paragraf, dan literasi teks.',
    sortOrder: 5,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 20),
    category: 'TWK',
    slug: 'twk-checks-and-balances',
    name: 'Saling Mengawasi dan Mengimbangi',
    parentGroup: 'Tes Wawasan Kebangsaan',
    description: 'Trias Politika, mekanisme saling mengawasi antarlembaga, hak DPR, uji materi MA/MK, dan Pasal 7A–7B.',
    sortOrder: 6,
    is2026Priority: true,
  },
  {
    id: seedUuid('0003', 21),
    category: 'TWK',
    slug: 'twk-tata-negara-hubungan-internasional',
    name: 'Tata Negara & Hubungan Internasional',
    parentGroup: 'Tes Wawasan Kebangsaan',
    description: 'Kewenangan Presiden, KY, MA, MK, politik luar negeri Bebas Aktif, ASEAN, UNHCR, OPEC, dan APEC.',
    sortOrder: 7,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 22),
    category: 'TWK',
    slug: 'twk-uud-1945-amandemen',
    name: 'UUD 1945 Setelah Amandemen',
    parentGroup: 'Tes Wawasan Kebangsaan',
    description: 'Pembukaan 4 alinea serta pemetaan Bab I–XVI, Pasal 1–37, rumpun HAM 28A–28J, dan Aturan Tambahan.',
    sortOrder: 8,
    is2026Priority: false,
  },

  // TIU (12 sub-topik meliputi Verbal 515, Numerik 1.145, Figural 192 — 1.852 soal Kurikulum 2026)
  {
    id: seedUuid('0003', 8),
    category: 'TIU',
    slug: 'tiu-verbal-analitis',
    name: 'Verbal: Penalaran Analitis',
    parentGroup: 'Kemampuan Verbal',
    description: 'Pemodelan urutan/jadwal, kursi berjajar & bertingkat, meja bundar, rute, tabel atribut, dan uji ketentuan.',
    sortOrder: 9,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 7),
    category: 'TIU',
    slug: 'tiu-verbal-induktif',
    name: 'Verbal: Penalaran Induktif',
    parentGroup: 'Kemampuan Verbal',
    description: 'Memperkuat/memperlemah argumen, simpulan logis, generalisasi sebab-akibat, serta analisis wacana grafik.',
    sortOrder: 10,
    is2026Priority: true,
  },
  {
    id: seedUuid('0003', 6),
    category: 'TIU',
    slug: 'tiu-verbal-silogisme',
    name: 'Verbal: Silogisme',
    parentGroup: 'Kemampuan Verbal',
    description: 'Penalaran deduktif kategorik, kondisional (Jika–Maka & Kecuali), disjungtif "atau", dan paragraf 3 premis.',
    sortOrder: 11,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 9),
    category: 'TIU',
    slug: 'tiu-numerik-berhitung-deret',
    name: 'Numerik: Deret Angka & Matriks',
    parentGroup: 'Kemampuan Numerik',
    description: 'Deret tabel suku ke-n, pola deret campuran, bertingkat, dan matriks 3×3/4 kolom (kisi-kisi 2026).',
    sortOrder: 12,
    is2026Priority: true,
  },
  {
    id: seedUuid('0003', 23),
    category: 'TIU',
    slug: 'tiu-numerik-hitung-cepat',
    name: 'Numerik: Hitung Cepat & Pecahan',
    parentGroup: 'Kemampuan Numerik',
    description: 'Operasi hitung campuran pecahan/desimal/persen dengan aturan coret & cek satuan kesetaraan bilangan.',
    sortOrder: 13,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 24),
    category: 'TIU',
    slug: 'tiu-numerik-kecukupan-data',
    name: 'Numerik: Kecukupan Data',
    parentGroup: 'Kemampuan Numerik',
    description: 'Evaluasi kecukupan pernyataan (1) dan (2) pada aljabar, geometri, untung-rugi, dan pertidaksamaan TIU 2026.',
    sortOrder: 14,
    is2026Priority: true,
  },
  {
    id: seedUuid('0003', 11),
    category: 'TIU',
    slug: 'tiu-numerik-soal-cerita',
    name: 'Numerik: Optimasi Biaya & Terapan',
    parentGroup: 'Kemampuan Numerik',
    description: 'Optimasi kombinasi kapasitas armada/ruang/paket hemat, ambang syarat batas, dan analisis biaya minimum.',
    sortOrder: 15,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 10),
    category: 'TIU',
    slug: 'tiu-numerik-perbandingan',
    name: 'Numerik: Perbandingan Kuantitatif',
    parentGroup: 'Kemampuan Numerik',
    description: 'Evaluasi hubungan X dan Y via strategi coret sama, substitusi/uji angka, serta perbandingan senilai & kecepatan.',
    sortOrder: 16,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 25),
    category: 'TIU',
    slug: 'tiu-numerik-taksiran',
    name: 'Numerik: Taksiran Bilangan',
    parentGroup: 'Kemampuan Numerik',
    description: 'Taksiran bulat, pecahan, desimal, persentase, dan akar kuadrat dengan pembulatan ramah & pengontrol arah galat.',
    sortOrder: 17,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 12),
    category: 'TIU',
    slug: 'tiu-figural-serial-analogi',
    name: 'Figural: Analogi Gambar',
    parentGroup: 'Kemampuan Figural',
    description: 'Identifikasi transformasi pasangan gambar (1):(2)=(3):(4) berbasis rotasi, pencerminan, ukuran, dan arsiran.',
    sortOrder: 18,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 13),
    category: 'TIU',
    slug: 'tiu-figural-matriks',
    name: 'Figural: Penalaran Matriks 2x2 & 3x3',
    parentGroup: 'Kemampuan Figural',
    description: 'Identifikasi aturan baris-kolom serta operasi XOR/gabungan bentuk pada kisi matriks figural 9 kotak.',
    sortOrder: 19,
    is2026Priority: true,
  },
  {
    id: seedUuid('0003', 26),
    category: 'TIU',
    slug: 'tiu-figural-serial',
    name: 'Figural: Serial Gambar',
    parentGroup: 'Kemampuan Figural',
    description: 'Pelacakan pergeseran posisi, sudut rotasi bertingkat, penambahan unsur, dan pola berselang-seling seri gambar.',
    sortOrder: 20,
    is2026Priority: false,
  },

  // TKP (6 topik)
  {
    id: seedUuid('0003', 14),
    category: 'TKP',
    slug: 'tkp-pelayanan-publik',
    name: 'Pelayanan Publik',
    parentGroup: 'Tes Karakteristik Pribadi',
    description: 'Orientasi kepuasan masyarakat sesuai standar pelayanan prima dan UU Pelayanan Publik.',
    sortOrder: 21,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 15),
    category: 'TKP',
    slug: 'tkp-jejaring-kerja',
    name: 'Jejaring Kerja',
    parentGroup: 'Tes Karakteristik Pribadi',
    description: 'Kolaborasi lintas unit, koordinasi tim, dan membangun relasi kerja konstruktif.',
    sortOrder: 22,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 16),
    category: 'TKP',
    slug: 'tkp-sosial-budaya',
    name: 'Sosial Budaya',
    parentGroup: 'Tes Karakteristik Pribadi',
    description: 'Empati, toleransi, dan adaptasi efektif di lingkungan kerja majemuk.',
    sortOrder: 23,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 17),
    category: 'TKP',
    slug: 'tkp-adaptasi-tik',
    name: 'Adaptasi Teknologi Informasi (TIK)',
    parentGroup: 'Tes Karakteristik Pribadi',
    description: 'Pemanfaatan SPBE, keamanan siber dasar, dan keterbukaan terhadap digitalisasi kerja.',
    sortOrder: 24,
    is2026Priority: true,
  },
  {
    id: seedUuid('0003', 18),
    category: 'TKP',
    slug: 'tkp-profesionalisme',
    name: 'Profesionalisme',
    parentGroup: 'Tes Karakteristik Pribadi',
    description: 'Tanggung jawab, ketuntasan kerja di bawah tekanan, dan kemandirian kompetensi.',
    sortOrder: 25,
    is2026Priority: false,
  },
  {
    id: seedUuid('0003', 19),
    category: 'TKP',
    slug: 'tkp-anti-radikalisme',
    name: 'Anti Radikalisme',
    parentGroup: 'Tes Karakteristik Pribadi',
    description: 'Deteksi dini paham intoleran/anti-Pancasila serta peneguhan netralitas ASN.',
    sortOrder: 26,
    is2026Priority: false,
  },
];

export const SEED_MATERIALS: LearningMaterialRecord[] = SEED_TOPICS.map((topic, idx) => {
  const curated =
    TWK_CURRICULUM_MATERIALS[topic.slug] ??
    TIU_CURRICULUM_MATERIALS[topic.slug] ??
    TKP_CURRICULUM_MATERIALS[topic.slug];
  return {
    id: seedUuid('0004', idx + 1),
    topicId: topic.id,
    topicSlug: topic.slug,
    category: topic.category,
    slug: `modul-${topic.slug}`,
    title: curated?.title ?? `Panduan Komprehensif ${topic.name} (Kurikulum 2026)`,
    summary: curated?.summary ?? topic.description,
    contentMarkdown:
      curated?.contentMarkdown ??
      [
        `## Ringkasan Materi ${topic.name}`,
        '',
        topic.description,
        '',
        '### Poin Kunci Kisi-Kisi KemenPAN-RB 2026',
        '- Pahami konteks studi kasus ASN modern dan keputusan berbasis regulasi.',
        '- Alokasikan waktu pengerjaan rata-rata **50–55 detik** per soal agar tidak mengorbankan subtes lain.',
        '- Gunakan Mini-Quiz di bawah modul untuk memvalidasi pemahaman konsep.',
      ].join('\n'),
    cheatsheetMarkdown:
      curated?.cheatsheetMarkdown ??
      [
        `### Cheatsheet Cepat: ${topic.name}`,
        '- Identifikasi kata kunci utama dalam 10 detik pertama.',
        '- Eliminasi minimal 2 opsi pengecoh yang ekstrem atau bertentangan dengan nilai dasar ASN.',
      ].join('\n'),
    estimatedReadMinutes: curated?.estimatedReadMinutes ?? 8,
    sortOrder: topic.sortOrder,
    isPublished: true,
  };
});

// ============================================================================
// BANK SOAL ASLI GOOGLE DRIVE + DISTRIBUSI ACAK ADIL 22 PAKET CAT 110 SOAL
// ============================================================================

export const ALL_TWK_DRIVE_QUESTIONS: QuestionRecord[] = [
  ...TWK_TYPED_DRILLING_QUESTIONS,
  ...TWK_CAMPURAN_QUESTIONS,
];

const TWK_TRYOUT_QUOTA: ReadonlyArray<{ slug: string; count: number }> = [
  { slug: 'twk-bela-negara', count: 6 },
  { slug: 'twk-empat-konsensus', count: 6 },
  { slug: 'twk-integritas', count: 5 },
  { slug: 'twk-nasionalisme', count: 4 },
  { slug: 'twk-bahasa-indonesia', count: 4 },
  { slug: 'twk-uud-1945-amandemen', count: 3 },
  { slug: 'twk-tata-negara-hubungan-internasional', count: 1 },
  { slug: 'twk-checks-and-balances', count: 1 },
];

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const copy = items.slice();
  const rand = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/**
 * Membagi 760 soal TWK Google Drive (Typed + # Campuran) ke seluruh 22 paket
 * Tryout (Part 1–21 & Tryout Akbar) secara adil per subtopik dan teracak tanpa duplikasi.
 */
function buildFairRandomTwkDecks(packageCount: number): QuestionRecord[][] {
  const poolsBySlug = TWK_TRYOUT_QUOTA.map((item, topicIdx) => {
    const filtered = ALL_TWK_DRIVE_QUESTIONS.filter(
      (q) => q.topicSlug === item.slug
    );
    return {
      slug: item.slug,
      countPerPackage: item.count,
      pool: seededShuffle(filtered, 202600 + topicIdx * 101),
    };
  });

  const decks: QuestionRecord[][] = [];
  for (let pkgIdx = 0; pkgIdx < packageCount; pkgIdx++) {
    const sliceForPkg: QuestionRecord[] = [];
    for (const bucket of poolsBySlug) {
      const start = pkgIdx * bucket.countPerPackage;
      const end = start + bucket.countPerPackage;
      sliceForPkg.push(...bucket.pool.slice(start, end));
    }
    decks.push(seededShuffle(sliceForPkg, 20261223 + pkgIdx * 317));
  }
  return decks;
}

// Indeks 0..20 = Part 1..21; Indeks 21 = Tryout Akbar Nasional
const TWK_TRYOUT_DECKS: QuestionRecord[][] = buildFairRandomTwkDecks(22);

const TKP_TRYOUT_SLUGS = [
  'tkp-pelayanan-publik',
  'tkp-profesionalisme',
  'tkp-jejaring-kerja',
  'tkp-sosial-budaya',
  'tkp-adaptasi-tik',
  'tkp-anti-radikalisme',
] as const;

/**
 * Menentukan kuota adil per paket (45 soal TKP):
 * Pelayanan Publik (76) = 8, Profesionalisme (76) = 8, lalu dari 4 aspek lainnya (masing-masing 72)
 * satu aspek mendapat 8 dan tiga aspek mendapat 7 secara bergiliran -> 8 + 8 + 8 + 7 + 7 + 7 = 45.
 */
function getTkpQuotaForPackage(pkgIdx: number): Record<string, number> {
  const rotatePool = [
    'tkp-jejaring-kerja',
    'tkp-sosial-budaya',
    'tkp-adaptasi-tik',
    'tkp-anti-radikalisme',
  ] as const;
  const bonusSlug = rotatePool[pkgIdx % rotatePool.length]!;
  return {
    'tkp-pelayanan-publik': 8,
    'tkp-profesionalisme': 8,
    'tkp-jejaring-kerja': bonusSlug === 'tkp-jejaring-kerja' ? 8 : 7,
    'tkp-sosial-budaya': bonusSlug === 'tkp-sosial-budaya' ? 8 : 7,
    'tkp-adaptasi-tik': bonusSlug === 'tkp-adaptasi-tik' ? 8 : 7,
    'tkp-anti-radikalisme': bonusSlug === 'tkp-anti-radikalisme' ? 8 : 7,
  };
}

/**
 * Membagi 440 soal TKP Google Drive (Typed + # Campuran) ke seluruh 22 paket
 * Tryout (Part 1–21 & Tryout Akbar) secara adil per 6 aspek dan acak.
 * Antrean berputar per-epoch teracak memastikan Part 1–9 (Bundling 3 & 6) nol duplikasi
 * lintas paket, nol ID ganda di satu paket, dan seluruh 440 soal terpakai merata.
 */
function buildFairRandomTkpDecks(packageCount: number): QuestionRecord[][] {
  const baseBySlug = new Map<string, QuestionRecord[]>(
    TKP_TRYOUT_SLUGS.map((slug) => [
      slug,
      ALL_TKP_DRIVE_QUESTIONS.filter((q) => q.topicSlug === slug),
    ])
  );

  const queueState = new Map<
    string,
    { epoch: number; items: QuestionRecord[]; cursor: number }
  >(
    TKP_TRYOUT_SLUGS.map((slug, topicIdx) => [
      slug,
      {
        epoch: 0,
        items: seededShuffle(baseBySlug.get(slug)!, 202650 + topicIdx * 131),
        cursor: 0,
      },
    ])
  );

  const drawForTopic = (slug: string, need: number): QuestionRecord[] => {
    const state = queueState.get(slug)!;
    const picked: QuestionRecord[] = [];
    const usedIds = new Set<string>();

    while (picked.length < need) {
      if (state.cursor >= state.items.length) {
        state.epoch += 1;
        const topicIdx = TKP_TRYOUT_SLUGS.indexOf(
          slug as (typeof TKP_TRYOUT_SLUGS)[number]
        );
        const fresh = seededShuffle(
          baseBySlug.get(slug)!,
          202650 + state.epoch * 997 + topicIdx * 131
        );
        state.items =
          usedIds.size === 0
            ? fresh
            : [
                ...fresh.filter((q) => !usedIds.has(q.id)),
                ...fresh.filter((q) => usedIds.has(q.id)),
              ];
        state.cursor = 0;
      }

      const candidate = state.items[state.cursor++]!;
      if (!usedIds.has(candidate.id)) {
        usedIds.add(candidate.id);
        picked.push(candidate);
      }
    }
    return picked;
  };

  const decks: QuestionRecord[][] = [];
  for (let pkgIdx = 0; pkgIdx < packageCount; pkgIdx++) {
    const quota = getTkpQuotaForPackage(pkgIdx);
    const sliceForPkg: QuestionRecord[] = [];
    for (const slug of TKP_TRYOUT_SLUGS) {
      sliceForPkg.push(...drawForTopic(slug, quota[slug]!));
    }
    decks.push(seededShuffle(sliceForPkg, 20261224 + pkgIdx * 409));
  }
  return decks;
}

// Indeks 0..20 = Part 1..21; Indeks 21 = Tryout Akbar Nasional
const TKP_TRYOUT_DECKS: QuestionRecord[][] = buildFairRandomTkpDecks(22);

const TIU_FIXED_QUOTA: ReadonlyArray<{ slug: string; count: number }> = [
  // Verbal = 10 soal/paket (220 total dari 515)
  { slug: 'tiu-verbal-silogisme', count: 4 },
  { slug: 'tiu-verbal-analitis', count: 3 },
  { slug: 'tiu-verbal-induktif', count: 3 },
  // Numerik = 18 soal/paket (396 total dari 1.145)
  { slug: 'tiu-numerik-berhitung-deret', count: 5 },
  { slug: 'tiu-numerik-hitung-cepat', count: 3 },
  { slug: 'tiu-numerik-taksiran', count: 3 },
  { slug: 'tiu-numerik-perbandingan', count: 3 },
  { slug: 'tiu-numerik-kecukupan-data', count: 2 },
  { slug: 'tiu-numerik-soal-cerita', count: 2 },
];

const TIU_MATRIKS_PACKAGES = new Set<number>([
  0, 1, 2, 4, 6, 8, 10, 12, 15, 18, 20, 21,
]);
const TIU_SERIAL_ONE_PACKAGES = new Set<number>([3, 7, 13, 19]);

/**
 * Membagi 770 soal TIU asli dari bank 1.852 soal Google Drive ke seluruh 22 paket
 * Tryout (Part 1–21 & Tryout Akbar) tanpa satu pun duplikasi lintas paket maupun
 * soal simulasi buatan: 10 Verbal + 18 Numerik + 7 Figural = 35 soal TIU/paket.
 */
function buildFairRandomTiuDecks(packageCount: number): QuestionRecord[][] {
  const fixedPools = TIU_FIXED_QUOTA.map((item, topicIdx) => ({
    slug: item.slug,
    countPerPackage: item.count,
    pool: seededShuffle(
      ALL_TIU_DRIVE_QUESTIONS.filter((q) => q.topicSlug === item.slug),
      2026300 + topicIdx * 109
    ),
  }));

  const figuralAnalogiPool = seededShuffle(
    ALL_TIU_DRIVE_QUESTIONS.filter(
      (q) => q.topicSlug === 'tiu-figural-serial-analogi'
    ),
    2026391
  );
  const figuralSerialPool = seededShuffle(
    ALL_TIU_DRIVE_QUESTIONS.filter((q) => q.topicSlug === 'tiu-figural-serial'),
    2026392
  );
  const figuralMatriksPool = seededShuffle(
    ALL_TIU_DRIVE_QUESTIONS.filter((q) => q.topicSlug === 'tiu-figural-matriks'),
    2026393
  );

  let analogiCursor = 0;
  let serialCursor = 0;
  let matriksCursor = 0;

  const decks: QuestionRecord[][] = [];
  for (let pkgIdx = 0; pkgIdx < packageCount; pkgIdx++) {
    const sliceForPkg: QuestionRecord[] = [];
    for (const bucket of fixedPools) {
      const start = pkgIdx * bucket.countPerPackage;
      sliceForPkg.push(...bucket.pool.slice(start, start + bucket.countPerPackage));
    }

    const matriksCount = TIU_MATRIKS_PACKAGES.has(pkgIdx) ? 1 : 0;
    const serialCount = TIU_SERIAL_ONE_PACKAGES.has(pkgIdx) ? 1 : 2;
    const analogiCount = 7 - matriksCount - serialCount;

    sliceForPkg.push(
      ...figuralMatriksPool.slice(matriksCursor, matriksCursor + matriksCount)
    );
    matriksCursor += matriksCount;

    sliceForPkg.push(
      ...figuralSerialPool.slice(serialCursor, serialCursor + serialCount)
    );
    serialCursor += serialCount;

    sliceForPkg.push(
      ...figuralAnalogiPool.slice(analogiCursor, analogiCursor + analogiCount)
    );
    analogiCursor += analogiCount;

    decks.push(seededShuffle(sliceForPkg, 20262400 + pkgIdx * 373));
  }
  return decks;
}

// Indeks 0..20 = Part 1..21; Indeks 21 = Tryout Akbar Nasional
const TIU_TRYOUT_DECKS: QuestionRecord[][] = buildFairRandomTiuDecks(22);

export { ALL_TIU_DRIVE_QUESTIONS, ALL_TKP_DRIVE_QUESTIONS };

/** Bank utuh 3.052 soal asli Google Drive (760 TWK + 1.852 TIU + 440 TKP) tanpa simulasi buatan. */
export const ALL_SEED_QUESTIONS: QuestionRecord[] = [
  ...ALL_TWK_DRIVE_QUESTIONS,
  ...ALL_TIU_DRIVE_QUESTIONS,
  ...ALL_TKP_DRIVE_QUESTIONS,
];

/** Bank lengkap Drilling & Mini-Quiz (760 TWK Drive + 1.852 TIU Drive + 440 TKP Drive = 3.052 soal). */
export const ALL_DRILLING_QUESTIONS: QuestionRecord[] = [
  ...ALL_TWK_DRIVE_QUESTIONS,
  ...ALL_TIU_DRIVE_QUESTIONS,
  ...ALL_TKP_DRIVE_QUESTIONS,
];

/** Set 110 soal asli untuk Paket Tryout Part 1 (30 TWK Drive + 35 TIU Drive + 45 TKP Drive). */
export const SEED_QUESTIONS: QuestionRecord[] = [
  ...TWK_TRYOUT_DECKS[0]!,
  ...TIU_TRYOUT_DECKS[0]!,
  ...TKP_TRYOUT_DECKS[0]!,
];

export interface TryoutBundleSeries {
  id: BundleSeriesId;
  slug: string;
  code: string;
  title: string;
  shortTitle: string;
  partRangeLabel: string;
  partStart: number;
  partEnd: number;
  totalPackages: number;
  description: string;
  scheduleNote: string;
  accentTone: 'primary' | 'success' | 'warning';
}

export const SEED_TRYOUT_BUNDLES: TryoutBundleSeries[] = [
  {
    id: 'BUNDLING_3',
    slug: 'bundling-3-to-skd',
    code: 'SERI-BUNDLE-03',
    title: 'Bundling 3 TO SKD 2026 (Part 1–3)',
    shortTitle: 'Bundling 3 TO SKD',
    partRangeLabel: 'Part 1 – 3',
    partStart: 1,
    partEnd: 3,
    totalPackages: 3,
    description:
      'Seri 3 paket Tryout CAT SKD penuh (330 soal). Setiap Part mencakup keseluruhan tipe soal SKD standar BKN 2026 — 30 TWK, 35 TIU, dan 45 TKP — untuk mengukur skor baseline dan ketepatan tempo.',
    scheduleNote: 'Seluruh Part 1–3 berisi simulasi SKD utuh (TWK + TIU + TKP) dan dapat dikerjakan kapan saja.',
    accentTone: 'success',
  },
  {
    id: 'BUNDLING_6',
    slug: 'bundling-6-to-skd',
    code: 'SERI-BUNDLE-06',
    title: 'Bundling 6 TO SKD 2026 (Part 4–9)',
    shortTitle: 'Bundling 6 TO SKD',
    partRangeLabel: 'Part 4 – 9',
    partStart: 4,
    partEnd: 9,
    totalPackages: 6,
    description:
      'Seri 6 paket Tryout CAT SKD utuh (660 soal). Setiap Part menguji keseluruhan komposisi tipe soal TWK, TIU, dan TKP standar KemenPAN-RB 2026 secara menyeluruh dalam satu simulasi 110 soal.',
    scheduleNote: 'Seluruh Part 4–9 berisi simulasi SKD lengkap 110 soal beserta pembahasan per nomor.',
    accentTone: 'primary',
  },
  {
    id: 'BUNDLING_12',
    slug: 'bundling-12-to-skd',
    code: 'SERI-BUNDLE-12',
    title: 'Bundling 12 TO SKD 2026 (Part 10–21)',
    shortTitle: 'Bundling 12 TO SKD',
    partRangeLabel: 'Part 10 – 21',
    partStart: 10,
    partEnd: 21,
    totalPackages: 12,
    description:
      'Seri intensif 12 paket Tryout CAT SKD menyeluruh (1.320 soal). Masing-masing Part menyajikan seluruh tipe soal TWK (30), TIU (35), dan TKP (45) untuk melatih konsistensi skor dan tempo < 54 detik/soal.',
    scheduleNote: 'Seluruh Part 10–21 berisi simulasi SKD utuh siap dikerjakan beruntun.',
    accentTone: 'warning',
  },
];

function buildPartQuestionRefs(partNumber: number): Array<{
  questionNumber: number;
  questionId: string;
}> {
  const deckIdx = Math.max(0, Math.min(20, partNumber - 1));
  const combined = [
    ...TWK_TRYOUT_DECKS[deckIdx]!,
    ...TIU_TRYOUT_DECKS[deckIdx]!,
    ...TKP_TRYOUT_DECKS[deckIdx]!,
  ];

  return combined.map((q, idx) => ({
    questionNumber: idx + 1,
    questionId: q.id,
  }));
}

function buildAkbarQuestionRefs(): Array<{
  questionNumber: number;
  questionId: string;
}> {
  const combined = [
    ...TWK_TRYOUT_DECKS[21]!,
    ...TIU_TRYOUT_DECKS[21]!,
    ...TKP_TRYOUT_DECKS[21]!,
  ];
  return combined.map((q, idx) => ({
    questionNumber: idx + 1,
    questionId: q.id,
  }));
}

function resolveBundleIdForPart(partNumber: number): BundleSeriesId {
  if (partNumber <= 3) return 'BUNDLING_3';
  if (partNumber <= 9) return 'BUNDLING_6';
  return 'BUNDLING_12';
}

function buildBundlingPackages(): ExamPackageRecord[] {
  const parts: ExamPackageRecord[] = [];
  for (let part = 1; part <= 21; part++) {
    const bundleId = resolveBundleIdForPart(part);
    const padPart = String(part).padStart(2, '0');
    const bundleTag =
      bundleId === 'BUNDLING_3'
        ? 'Bundling 3 TO'
        : bundleId === 'BUNDLING_6'
          ? 'Bundling 6 TO'
          : 'Bundling 12 TO';

    parts.push({
      id:
        part === 1
          ? DEFAULT_MANDIRI_PACKAGE_ID
          : seedUuid('0005', 100 + part),
      code: `SKD-2026-PART-${padPart}`,
      title: `Tryout CAT SKD 2026 — Part ${part} (Full SKD: TWK · TIU · TKP)`,
      description: `Paket Part ${part} pada seri ${bundleTag}: simulasi CAT SKD utuh 110 soal yang mencakup keseluruhan tipe soal TWK (30 soal), TIU (35 soal), dan TKP (45 soal) lengkap dengan pembahasan & analisis hasil belajar.`,
      mode: 'MANDIRI',
      bundleId,
      partNumber: part,
      packageNumber: part,
      isFree: part === 1,
      totalQuestions: 110,
      twkCount: 30,
      tiuCount: 35,
      tkpCount: 45,
      scheduledStartAt: null,
      scheduledEndAt: null,
      isPublished: true,
      questionRefs: buildPartQuestionRefs(part),
    });
  }
  return parts;
}

export const SEED_PACKAGES: ExamPackageRecord[] = [
  ...buildBundlingPackages(),
  {
    id: DEFAULT_AKBAR_PACKAGE_ID,
    code: 'TRYOUT-AKBAR-2026-01',
    title: 'Tryout Akbar Nasional CPNS 2026 — Seri Pembuka',
    description:
      'Simulasi serentak nasional 110 soal standar BKN untuk pemetaan penguasaan TWK, TIU, TKP dan analisis hasil belajar.',
    mode: 'AKBAR',
    bundleId: null,
    partNumber: null,
    packageNumber: 22,
    isFree: false,
    totalQuestions: 110,
    twkCount: 30,
    tiuCount: 35,
    tkpCount: 45,
    scheduledStartAt: '2026-08-01T01:00:00.000Z',
    scheduledEndAt: '2026-08-02T16:59:59.000Z',
    isPublished: true,
    questionRefs: buildAkbarQuestionRefs(),
  },
];

export const SEED_FORMATIONS: FormationRecord[] = [
  {
    id: seedUuid('0020', 1),
    fiscalYear: 2026,
    institutionCode: 'KEMENKOMDIGI',
    institutionName: 'Kementerian Komunikasi dan Digital',
    institutionType: 'KEMENTERIAN',
    workUnit: 'Direktorat Layanan Aplikasi Informatika Pemerintahan',
    positionName: 'Pranata Komputer Ahli Pertama',
    educationLevel: 'D4_S1',
    majors: ['S-1 Teknik Informatika', 'S-1 Ilmu Komputer', 'S-1 Sistem Informasi'],
    needType: 'UMUM',
    placementLocation: 'Jakarta Pusat',
    province: 'DKI Jakarta',
    quota: 12,
    estimatedApplicants: 780,
    tighteningRatio: 65.0,
    salaryMin: 9500000,
    salaryMax: 13200000,
    jobDescription:
      'Merancang, membangun, dan memelihara sistem pemerintahan berbasis elektronik (SPBE) nasional serta keamanan infrastruktur layanan publik digital.',
    specialRequirements: [
      'IPK minimal 3.00 skala 4.00',
      'Sertifikat TOEFL ITP >= 475 atau setara',
      'Usia maksimal 35 tahun saat melamar',
    ],
    maxAgeYears: 35,
    requiresStr: false,
    englishCertMin: 'TOEFL ITP >= 475',
    isActive: true,
  },
  {
    id: seedUuid('0020', 2),
    fiscalYear: 2026,
    institutionCode: 'KEMENKEU',
    institutionName: 'Kementerian Keuangan',
    institutionType: 'KEMENTERIAN',
    workUnit: 'Direktorat Jenderal Pajak — Kantor Pusat',
    positionName: 'Pranata Komputer Ahli Pertama (Data & Keamanan)',
    educationLevel: 'D4_S1',
    majors: ['S-1 Teknik Informatika', 'S-1 Statistika', 'S-1 Sains Data'],
    needType: 'CUMLAUDE',
    placementLocation: 'Jakarta Selatan',
    province: 'DKI Jakarta',
    quota: 8,
    estimatedApplicants: 240,
    tighteningRatio: 30.0,
    salaryMin: 11500000,
    salaryMax: 16500000,
    jobDescription:
      'Mengelola analitik big data perpajakan, arsitektur integrasi API inti, dan audit keamanan sistem transaksi.',
    specialRequirements: [
      'Lulusan PTN/PTS terakreditasi Unggul berpredikat Cum Laude',
      'TOEFL ITP >= 500',
    ],
    maxAgeYears: 35,
    requiresStr: false,
    englishCertMin: 'TOEFL ITP >= 500',
    isActive: true,
  },
  {
    id: seedUuid('0020', 3),
    fiscalYear: 2026,
    institutionCode: 'BKN',
    institutionName: 'Badan Kepegawaian Negara',
    institutionType: 'LEMBAGA',
    workUnit: 'Pusat Pengembangan Sistem Seleksi (PPSS)',
    positionName: 'Pranata Komputer Ahli Pertama',
    educationLevel: 'D4_S1',
    majors: ['S-1 Teknik Informatika', 'S-1 Rekayasa Perangkat Lunak', 'D-IV Teknik Informatika'],
    needType: 'UMUM',
    placementLocation: 'Jakarta Timur',
    province: 'DKI Jakarta',
    quota: 10,
    estimatedApplicants: 420,
    tighteningRatio: 42.0,
    salaryMin: 8900000,
    salaryMax: 12100000,
    jobDescription:
      'Mengembangkan platform Computer Assisted Test (CAT) dan manajemen data ASN nasional skala tinggi.',
    specialRequirements: ['IPK minimal 3.00', 'Portofolio pengembangan sistem terdistribusi nilai tambah'],
    maxAgeYears: 35,
    requiresStr: false,
    englishCertMin: 'TOEFL >= 450',
    isActive: true,
  },
  {
    id: seedUuid('0020', 4),
    fiscalYear: 2026,
    institutionCode: 'PEMPROV_JABAR',
    institutionName: 'Pemerintah Provinsi Jawa Barat',
    institutionType: 'PEMDA_PROV',
    workUnit: 'Dinas Komunikasi dan Informatika',
    positionName: 'Pranata Komputer Terampil',
    educationLevel: 'D3',
    majors: ['D-III Manajemen Informatika', 'D-III Teknik Informatika'],
    needType: 'UMUM',
    placementLocation: 'Kota Bandung',
    province: 'Jawa Barat',
    quota: 6,
    estimatedApplicants: 318,
    tighteningRatio: 53.0,
    salaryMin: 7200000,
    salaryMax: 9800000,
    jobDescription:
      'Menjalankan operasional jaringan intra-pemerintah daerah dan pemeliharaan aplikasi layanan warga.',
    specialRequirements: ['IPK minimal 2.85'],
    maxAgeYears: 35,
    requiresStr: false,
    englishCertMin: null,
    isActive: true,
  },
  {
    id: seedUuid('0020', 5),
    fiscalYear: 2026,
    institutionCode: 'KEMENKES',
    institutionName: 'Kementerian Kesehatan',
    institutionType: 'KEMENTERIAN',
    workUnit: 'RSUP Dr. Sardjito Yogyakarta',
    positionName: 'Perawat Terampil',
    educationLevel: 'D3',
    majors: ['D-III Keperawatan'],
    needType: 'UMUM',
    placementLocation: 'Sleman',
    province: 'DI Yogyakarta',
    quota: 25,
    estimatedApplicants: 1125,
    tighteningRatio: 45.0,
    salaryMin: 6800000,
    salaryMax: 9400000,
    jobDescription:
      'Memberikan asuhan keperawatan klinik rawat inap dan gawat darurat sesuai standar akreditasi rumah sakit.',
    specialRequirements: ['Wajib memiliki STR aktif', 'IPK minimal 2.75'],
    maxAgeYears: 35,
    requiresStr: true,
    englishCertMin: null,
    isActive: true,
  },
  {
    id: seedUuid('0020', 6),
    fiscalYear: 2026,
    institutionCode: 'KEMENKUM',
    institutionName: 'Kementerian Hukum',
    institutionType: 'KEMENTERIAN',
    workUnit: 'Kantor Wilayah Kalimantan Timur',
    positionName: 'Penjaga Tahanan (Pria)',
    educationLevel: 'SMA_SMK',
    majors: ['SMA Sederajat', 'SMK Sederajat'],
    needType: 'UMUM',
    placementLocation: 'Kota Samarinda',
    province: 'Kalimantan Timur',
    quota: 40,
    estimatedApplicants: 3800,
    tighteningRatio: 95.0,
    salaryMin: 5600000,
    salaryMax: 7500000,
    jobDescription:
      'Melaksanakan pengamanan, pembinaan, dan pelayanan warga binaan pemasyarakatan.',
    specialRequirements: [
      'Usia 18–28 tahun',
      'Tinggi badan minimal sesuai ketentuan pengumuman resmi',
      'Domisili KTP sesuai wilayah kanwil',
    ],
    maxAgeYears: 28,
    requiresStr: false,
    englishCertMin: null,
    isActive: true,
  },
  {
    id: seedUuid('0020', 7),
    fiscalYear: 2026,
    institutionCode: 'BAPPENAS',
    institutionName: 'Kementerian PPN / Bappenas',
    institutionType: 'KEMENTERIAN',
    workUnit: 'Kedeputian Bidang Ekonomi',
    positionName: 'Perencana Ahli Pertama',
    educationLevel: 'S2',
    majors: ['S-2 Kebijakan Publik', 'S-2 Ilmu Ekonomi', 'S-2 Perencanaan Wilayah'],
    needType: 'UMUM',
    placementLocation: 'Jakarta Pusat',
    province: 'DKI Jakarta',
    quota: 5,
    estimatedApplicants: 165,
    tighteningRatio: 33.0,
    salaryMin: 11000000,
    salaryMax: 15400000,
    jobDescription:
      'Menyusun analisis kebijakan pembangunan jangka menengah nasional dan evaluasi proyek strategis.',
    specialRequirements: ['IELTS >= 6.0 atau TOEFL ITP >= 525', 'IPK S2 minimal 3.25'],
    maxAgeYears: 35,
    requiresStr: false,
    englishCertMin: 'IELTS >= 6.0 / TOEFL ITP >= 525',
    isActive: true,
  },
  {
    id: seedUuid('0020', 8),
    fiscalYear: 2026,
    institutionCode: 'PEMKAB_JAYAPURA',
    institutionName: 'Pemerintah Kabupaten Jayapura',
    institutionType: 'PEMDA_KAB_KOTA',
    workUnit: 'Badan Kepegawaian dan Pengembangan SDM',
    positionName: 'Analis Sumber Daya Manusia Aparatur Ahli Pertama',
    educationLevel: 'D4_S1',
    majors: ['S-1 Administrasi Publik', 'S-1 Hukum', 'S-1 Psikologi'],
    needType: 'PUTRA_PAPUA',
    placementLocation: 'Sentani, Jayapura',
    province: 'Papua',
    quota: 4,
    estimatedApplicants: 56,
    tighteningRatio: 14.0,
    salaryMin: 6900000,
    salaryMax: 9100000,
    jobDescription:
      'Mengelola perencanaan kebutuhan ASN daerah, asesmen kompetensi, dan pengembangan karier pegawai.',
    specialRequirements: ['Khusus Putra/Putri Papua dengan dokumen garis keturunan/domisili resmi'],
    maxAgeYears: 35,
    requiresStr: false,
    englishCertMin: null,
    isActive: true,
  },
];

export const SEED_PINNED_FORMATIONS: PinnedFormationRecord[] = [
  {
    id: seedUuid('0030', 1),
    userId: DEMO_USER_ID,
    formationId: seedUuid('0020', 1),
    isPrimary: true,
    slotOrder: 1,
    createdAt: '2026-08-01T00:00:00.000Z',
  },
  {
    id: seedUuid('0030', 2),
    userId: DEMO_USER_ID,
    formationId: seedUuid('0020', 3),
    isPrimary: false,
    slotOrder: 2,
    createdAt: '2026-08-01T00:05:00.000Z',
  },
];

export interface SeedRankingSnapshot {
  packageId: string;
  formationId: string;
  participantCount: number;
  skbCutoffRank: number;
  skbCutoffScore: number;
  medianScore: number;
  p90Score: number;
  /** Distribusi sampel skor peserta pada formasi untuk simulasi peringkat lokal */
  sampleCompetitorScores: number[];
}

export const SEED_RANKING_SNAPSHOTS: SeedRankingSnapshot[] = [
  {
    packageId: DEFAULT_MANDIRI_PACKAGE_ID,
    formationId: seedUuid('0020', 1),
    participantCount: 120,
    skbCutoffRank: 36, // 3 x quota (12)
    skbCutoffScore: 412,
    medianScore: 374,
    p90Score: 438,
    sampleCompetitorScores: [
      462, 455, 449, 442, 438, 435, 431, 428, 425, 422, 419, 416, 412, 408, 403, 398,
      392, 388, 384, 379, 374, 369, 364, 358, 350, 342, 335, 325, 310, 295,
    ],
  },
  {
    packageId: DEFAULT_MANDIRI_PACKAGE_ID,
    formationId: seedUuid('0020', 3),
    participantCount: 90,
    skbCutoffRank: 30, // 3 x quota (10)
    skbCutoffScore: 398,
    medianScore: 362,
    p90Score: 425,
    sampleCompetitorScores: [
      450, 444, 436, 429, 425, 419, 414, 409, 404, 398, 393, 388, 381, 375, 368, 362,
      355, 348, 340, 332, 320, 305,
    ],
  },
];

export function getDefaultTrackLabel(track: ApplicantTrack): string {
  return SEED_REGULATIONS.find((r) => r.track === track)?.label ?? track;
}
