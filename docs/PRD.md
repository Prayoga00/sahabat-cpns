# Product Requirements Document (PRD): Sahabat CPNS

| Atribut | Keterangan |
| :--- | :--- |
| **Nama Produk** | Sahabat CPNS — Platform Persiapan, Simulasi CAT & Analisa Formasi CPNS 2026 |
| **Alias / Codename** | Sobat CPNS |
| **Versi Dokumen** | 1.0 (Engineering & Design Specification) |
| **Stack Utama** | React 19 (TypeScript, Vite), Tailwind CSS + Shadcn/UI, Vercel (Edge Network, Serverless Functions, Cron), PostgreSQL (Prisma + PgBouncer/Supabase Pooler), Upstash Redis |
| **Acuan Kurikulum** | Kisi-Kisi & Ketentuan Seleksi Kompetensi Dasar (SKD) KemenPAN-RB Tahun Anggaran 2026 |
| **Target Pengguna** | Pelamar CPNS Jalur Umum & Jalur Kebutuhan Khusus (*Cum Laude*, Diaspora, Penyandang Disabilitas, Putra/Putri Papua & Daerah Tertinggal) |

---

## 1. Ringkasan Eksekutif & Tujuan Produk

### 1.1 Pernyataan Masalah

Pelamar CPNS menghadapi tiga hambatan utama dalam persiapan Seleksi Kompetensi Dasar (SKD):

1. **Materi Tidak Terkurasi**: Banyak sumber belajar masih menggunakan pola soal lama dan belum menyesuaikan pembaruan kisi-kisi KemenPAN-RB 2026 (seperti penalaran induktif dan penalaran matriks pada TIU, studi kasus integritas/bela negara pada TWK, serta adaptasi teknologi informasi pada TKP).
2. **Kurang Terbiasa dengan Tekanan CAT**: Pelamar sering kehabisan waktu saat mengerjakan 110 soal dalam 100 menit karena tidak memiliki strategi alokasi detik per soal.
3. **Minim Data Pemetaan Peluang**: Pelamar memilih formasi tanpa mengetahui rasio keketatan atau posisi skor tryout mereka terhadap batas perankingan 3 kali kuota formasi untuk lolos ke tahap Seleksi Kompetensi Bidang (SKB).

### 1.2 Tujuan Produk

- Menyediakan modul materi TWK, TIU, dan TKP terstruktur sesuai kisi-kisi terbaru KemenPAN-RB 2026 lengkap dengan latihan mikro (Mini-Quiz).
- Menghadirkan Simulasi Tryout CAT SKD dengan pengalaman antarmuka, pembobotan nilai, dan mekanisme waktu yang menyerupai sistem CAT BKN.
- Menyajikan Dashboard Analisa Tryout berbasis data untuk memetakan kelemahan sub-materi, efisiensi waktu pengerjaan, dan simulasi peluang lolos SKB (batas 3x kuota).
- Menyediakan Direktori Formasi CPNS 2026 dengan filter multi-kriteria yang terintegrasi langsung dengan target belajar pengguna.

### 1.3 Batasan Ruang Lingkup (*Non-Goals* v1.0)

Untuk menjaga fokus eksekusi dalam roadmap 12 minggu, versi 1.0 **tidak** mencakup:

- Integrasi langsung dengan portal resmi SSCASN BKN atau pengiriman dokumen pendaftaran resmi.
- Modul latihan Seleksi Kompetensi Bidang (SKB) spesifik per jabatan/kementerian (fokus v1.0 adalah SKD + pemetaan peluang lolos menuju SKB).
- Aplikasi mobile native (iOS/Android); pengalaman mobile diakomodasi melalui antarmuka web responsif (*mobile-first*).
- Forum komunitas terbuka atau fitur bimbingan belajar tatap muka (*live video tutoring*).

---

## 2. Arsitektur Teknologi (React & Vercel Ecosystem)

Sistem dirancang menggunakan arsitektur serverless modern agar mampu menangani lonjakan trafik tinggi saat masa pendaftaran CPNS dan Tryout Akbar Nasional tanpa pengelolaan server manual.

```text
[Client Browser / Mobile Web]
       │
       ▼
[Vercel Edge Network (CDN & Static Assets)]
       │
       ├──► [React 19 SPA (TypeScript + Vite + Tailwind CSS + Shadcn/UI)]
       │         ├── State Ujian & Timer: Zustand + LocalStorage Fallback
       │         ├── Data Fetching & Cache: TanStack Query
       │         └── Visualisasi & Rumus: Recharts + KaTeX
       │
       └──► [Vercel Serverless & Edge Functions (/api/*)]
                 ├── /api/exam/*       ──► [Upstash Redis] (Auto-save jawaban real-time)
                 ├── /api/analytics/*  ──► [PostgreSQL / Supabase] (Agregasi skor & ranking)
                 └── /api/formations/* ──► [PostgreSQL + Edge Cache ISR] (Pencarian formasi)
```

| Komponen | Teknologi | Spesifikasi & Justifikasi |
| :--- | :--- | :--- |
| **Frontend Core** | React 19 + TypeScript + Vite | Komponen modular, *strict type-checking* untuk mencegah bug perhitungan skor, dan ukuran bundle ringan. |
| **UI & Styling** | Tailwind CSS + Shadcn/UI | Desain responsif (*mobile-first*), dukungan mode kontras tinggi, dan komponen aksesibel (WCAG AA). |
| **Chart & Math** | Recharts & KaTeX | Grafik radar penguasaan sub-materi, tren skor historis, serta rendering persamaan numerik TIU secara presisi. |
| **Hosting & API** | Vercel (Serverless Functions & Edge Cache) | *Auto-scaling* otomatis, *preview deployment* per pull request, dan caching tingkat Edge untuk data formasi. |
| **Database Utama** | PostgreSQL (Supabase / Vercel Postgres) + Prisma | Penyimpanan relasional untuk bank soal, profil pengguna, riwayat tryout, dan ribuan data formasi CPNS 2026. |
| **In-Memory Cache** | Upstash Redis | Menampung pengiriman jawaban peserta tiap klik selama ujian berlangsung sebelum disimpan permanen saat ujian selesai. |

---

## 3. Arsitektur Informasi & Alur Pengguna (*User Flow*)

```text
Landing Page ──► Login / Register (Google OAuth / Email)
                       │
                       ▼
           Onboarding: Pilih Jalur Pelamar & Target Formasi 2026
                       │
       ┌───────────────┼───────────────┬───────────────┐
       ▼               ▼               ▼               ▼
[Materi SKD 2026] [Tryout CAT]  [Analisa Tryout] [Formasi 2026]
  ├─ TWK            ├─ Mandiri     ├─ Status PG     ├─ Filter Jurusan
  ├─ TIU            └─ Akbar       ├─ Radar Topik   ├─ Rasio Keketatan
  ├─ TKP                           ├─ Waktu/Soal    └─ Pin Target Formasi
  └─ Mini Quiz                     └─ Peluang 3x SKB
```

---

## 4. Spesifikasi Fungsional, User Stories & Acceptance Criteria

### Epic 1: Autentikasi & Kalibrasi Jalur Seleksi (KepmenPAN-RB 2026)

- **User Story**: Sebagai pelamar CPNS, saya ingin mengatur jalur pendaftaran (Umum atau Kebutuhan Khusus) agar standar nilai ambang batas (*passing grade*) dan durasi ujian di aplikasi sesuai dengan kategori saya.
- **Business Rules**:
  - Parameter *passing grade* dan durasi disimpan dalam tabel konfigurasi sistem (`exam_regulations`) sehingga admin dapat memperbarui angka resmi sesuai keputusan terbaru KemenPAN-RB 2026 tanpa mengubah kode aplikasi.
  - Kategori pelamar mencakup:
    1. **Umum** (Durasi standar 100 menit)
    2. **Cum Laude / Lulusan Terbaik** (Durasi standar 100 menit)
    3. **Diaspora** (Durasi standar 100 menit)
    4. **Penyandang Disabilitas** (Non-sensorik netra: 100 menit; **Disabilitas Sensorik Netra**: 130 menit)
    5. **Putra/Putri Papua & Daerah Tertinggal** (Durasi standar 100 menit)
  - Validasi kelulusan pada jalur khusus tertentu dapat menggunakan kombinasi ambang batas khusus (misalnya batas minimal TIU dan Total Nilai SKD kumulatif sesuai regulasi resmi tahun berjalan).
- **Acceptance Criteria**:
  - *Given* pengguna baru selesai mendaftar, *When* memilih jalur pelamar pada halaman profil atau onboarding, *Then* sistem otomatis menerapkan durasi ujian dan ambang batas kelulusan yang sesuai pada seluruh simulasi tryout berikutnya.

### Epic 2: Modul Materi TIU, TWK, TKP Terbaru 2026

- **User Story**: Sebagai peserta belajar, saya ingin mempelajari materi yang terpetakan berdasarkan sub-topik resmi 2026 disertai rangkuman cepat dan latihan soal agar belajar lebih terarah.
- **Struktur Kurikulum**:
  1. **Tes Wawasan Kebangsaan (TWK)**:
     - *Nasionalisme*: Implementasi semangat kebangsaan dalam konteks pelayanan publik.
     - *Integritas*: Kejujuran, konsistensi nilai, dan pencegahan tindak pidana korupsi.
     - *Bela Negara*: Kesadaran menjaga kedaulatan dan ketahanan nasional berbasis studi kasus.
     - *Empat Konsensus Kebangsaan*: Pancasila, UUD NRI 1945, NKRI, dan Bhinneka Tunggal Ika.
     - *Bahasa Indonesia*: Ejaan yang Disempurnakan (EYD V), kalimat efektif, penalaran paragraf, dan literasi teks.
  2. **Tes Intelegensia Umum (TIU)**:
     - *Kemampuan Verbal*: Silogisme (penalaran deduktif), Penalaran Induktif (generalisasi pola dari premis terpisah), dan Penalaran Analitis.
     - *Kemampuan Numerik*: Berhitung cepat, Deret Angka, Perbandingan Kuantitatif (2–3 variabel), dan Soal Cerita terapan.
     - *Kemampuan Figural*: Serial gambar, Analogi gambar, dan Penalaran Matriks ($2\times 2$ / $3\times 3$).
  3. **Tes Karakteristik Pribadi (TKP)**:
     - *Pelayanan Publik*, *Jejaring Kerja*, *Sosial Budaya*, *Adaptasi Teknologi Informasi dan Komunikasi (TIK)*, *Profesionalisme*, dan *Anti Radikalisme*.
- **Fitur & Acceptance Criteria**:
  - *Given* pengguna membuka satu sub-bab materi, *When* membaca hingga bagian bawah, *Then* pengguna dapat membuka tab *Cheatsheet* (rumus/poin kunci), menandai materi (*Bookmark*), dan mengerjakan 5–10 soal *Mini-Quiz* dengan pembahasan instan.

### Epic 3: Simulasi Tryout CAT SKD

- **User Story**: Sebagai peserta tryout, saya ingin mengerjakan 110 soal dalam antarmuka CAT berstandar BKN dengan timer akurat dan penyimpanan otomatis agar tidak kehilangan jawaban saat jaringan tidak stabil.
- **Mode Tryout**:
  - **Tryout Mandiri**: Dapat dimulai kapan saja oleh pengguna.
  - **Tryout Akbar Nasional**: Paket terjadwal dengan jendela waktu mulai/selesai bersama dan papan peringkat nasional + simulasi 3x kuota SKB.
- **Komposisi & Bobot Penilaian**:

| Subtes | Jumlah Soal | Skor Benar / Opsi | Skor Salah / Kosong | Skor Maksimal |
| :--- | :---: | :--- | :---: | :---: |
| **TWK** | 30 | +5 | 0 | 150 |
| **TIU** | 35 | +5 | 0 | 175 |
| **TKP** | 45 | Bobot bertingkat 1 – 5 | 0 | 225 |
| **Total** | **110** | — | — | **550** |

- **Spesifikasi Antarmuka & Kontrol Ujian**:
  - **Panel Navigasi 110 Nomor**: Menampilkan grid nomor soal dengan kode warna: Hijau (Dijawab), Kuning (Ragu-ragu), Putih/Abu (Belum dijawab), dan border biru untuk soal aktif.
  - **Navigasi Keyboard**: Dukungan tombol `A`–`E` untuk memilih jawaban, `Enter` untuk Simpan & Lanjutkan, `R` untuk Tandai Ragu-Ragu, serta panah kiri/kanan (`←`/`→`) untuk berpindah nomor.
  - **Sinkronisasi Waktu & Auto-Save**: Timer menghitung mundur berdasarkan `server_end_time` (mencegah manipulasi jam perangkat). Setiap klik jawaban langsung disimpan ke `localStorage` dan dikirim secara *debounced* ke `/api/exam/sync-answer` (Upstash Redis).
- **Acceptance Criteria**:
  - *Given* pengguna sedang mengerjakan ujian dan mengalami refresh browser atau putus koneksi selama 30 detik, *When* halaman dimuat ulang, *Then* seluruh jawaban sebelumnya tetap terisi dan timer melanjutkan sisa waktu aktual dari server.
  - *Given* waktu hitung mundur mencapai `00:00:00`, *When* batas waktu berakhir, *Then* sistem otomatis mengunci input, mengirimkan seluruh jawaban ke server, dan mengarahkan pengguna ke halaman hasil.

### Epic 4: Analisa Tryout (*Smart Analytics Dashboard*)

- **User Story**: Sebagai peserta yang telah menyelesaikan tryout, saya ingin melihat rincian kelemahan sub-topik, kecepatan menjawab, dan posisi peringkat saya terhadap formasi tujuan.
- **Komponen Analisa**:
  1. **Kartu Skor & Validasi Ambang Batas**: Menampilkan skor TWK, TIU, TKP, Total Skor, serta indikator *Lulus Passing Grade* atau *Tidak Lulus* (validasi per subtes sesuai jalur regulasi pengguna, bukan sekadar total skor).
  2. **Peta Penguasaan Sub-Topik (Radar & Bar Chart)**: Mengelompokkan akurasi per sub-materi ke dalam 3 status:
     - **Optimal** ($\ge 80\%$)
     - **Perlu Latihan** ($60\% - 79\%$)
     - **Prioritas Belajar** ($< 60\%$)
     disertai tautan langsung ke modul materi terkait.
  3. **Analisa Manajemen Waktu**: Membandingkan rata-rata detik pengerjaan pengguna per subtes terhadap waktu ideal ($\approx 54{,}5\text{ detik/soal}$), serta daftar **5 Soal Terlama** yang menguras waktu pengguna.
  4. **Simulasi Perankingan & Peluang Tahap SKB (3x Kuota)**: Membandingkan skor pengguna dengan peserta lain yang menargetkan formasi sama, menampilkan estimasi peringkat serta status apakah masuk dalam batas 3 kali jumlah formasi yang dibutuhkan untuk melaju ke tahap SKB.
  5. **Pembahasan Interaktif**: Filter soal (*Semua*, *Salah*, *Kosong*, *TKP Poin < 5*). Khusus TKP menampilkan urutan skor poin $5 \rightarrow 1$ untuk setiap pilihan jawaban beserta alasan psikologis/regulasinya.
- **Acceptance Criteria**:
  - *Given* pengguna menyelesaikan paket tryout, *When* membuka halaman analisa, *Then* grafik radar sub-topik, *breakdown* waktu per soal, dan status kelulusan ambang batas tampil dalam waktu $< 1{,}5\text{ detik}$.

### Epic 5: Eksplorasi & Perbandingan Formasi CPNS 2026

- **User Story**: Sebagai calon pelamar CPNS 2026, saya ingin mencari formasi yang sesuai dengan kualifikasi pendidikan saya dan membandingkan tingkat persaingannya.
- **Fitur Utama**:
  - **Filter Pencarian**: Jenjang Pendidikan (`SMA/SMK`, `D-III`, `D-IV/S-1`, `S-2`), Program Studi/Jurusan, Instansi (Kementerian/Lembaga/Pemda), Jenis Kebutuhan (Umum/Khusus), Lokasi Penempatan, dan Rentang Penghasilan.
  - **Detail Formasi**: Nama jabatan, unit kerja, jumlah kuota, estimasi jumlah pelamar, Rasio Keketatan (`Pelamar : Kuota`), uraian tugas, dan syarat dokumen khusus (misal: sertifikat bahasa Inggris, STR, atau batas usia).
  - **Pin Target Formasi**: Pengguna dapat menetapkan **1 Formasi Utama** dan hingga **2 Formasi Pembanding** untuk disinkronkan ke modul Analisa Tryout.
- **Acceptance Criteria**:
  - *Given* pengguna memasukkan jurusan `"S-1 Teknik Informatika"` dan instansi `"Kementerian"`, *When* menekan tombol cari, *Then* sistem menampilkan daftar formasi relevan dengan paginasi cepat melalui Vercel Edge Cache dalam waktu $< 300\text{ ms}$.

---

## 5. Spesifikasi Kontrak API (Vercel Serverless Functions)

Seluruh logika keamanan ujian dan kalkulasi nilai dieksekusi di sisi server (`/api/*`) untuk memastikan kunci jawaban dan bobot opsi tidak pernah terkirim ke browser sebelum ujian berakhir.

| Endpoint | Method | Fungsi Utama | Payload / Parameter Kunci |
| :--- | :---: | :--- | :--- |
| `/api/exam/start` | `POST` | Memulai sesi ujian & mengembalikan daftar soal tanpa kunci jawaban | Body: `{ packageId }` $\rightarrow$ Res: `{ attemptId, serverEndTime, questions[] }` |
| `/api/exam/sync-answer` | `POST` | Menyimpan jawaban & durasi per soal ke Redis secara real-time | Body: `{ attemptId, questionId, option, isDoubtful, timeSpentSec }` |
| `/api/exam/submit` | `POST` | Menyelesaikan ujian, menghitung skor resmi di server, simpan ke Postgres | Body: `{ attemptId }` $\rightarrow$ Res: `{ scoreTwk, scoreTiu, scoreTkp, isPassedPg }` |
| `/api/analytics/[attemptId]` | `GET` | Mengambil data grafik radar sub-topik, analisa waktu, pembahasan & simulasi 3x kuota | Params: `attemptId` $\rightarrow$ Res: `{ topicBreakdown[], timeStats, ranking3x, answers[] }` |
| `/api/formations` | `GET` | Pencarian & filter formasi CPNS 2026 (di-cache di Vercel Edge) | Query: `?edu=...&major=...&institution=...&type=...&page=1` |

*(Spesifikasi lengkap request/response schema, error codes, dan endpoint pendukung tersedia di `docs/API_SPEC.md`.)*

---

## 6. Persyaratan Non-Fungsional & Mitigasi Risiko

1. **Keamanan & Anti-Kecurangan**:
   - Objek soal yang dikirim saat sesi ujian hanya berisi `id`, `category`, `question_text`, `image_url`, dan `options: [{ key: "A", text: "..." }]` tanpa field `is_correct` atau `score_weight`.
   - Validasi batas waktu di endpoint `/api/exam/submit` menggunakan timestamp server (dengan toleransi latensi jaringan maksimal 5 detik).
   - Row-Level Security (RLS) pada PostgreSQL membatasi akses data privat peserta (`exam_attempts`, `attempt_answers`, `user_pinned_formations`, `user_material_bookmarks`).
2. **Skalabilitas Saat Trafik Tinggi**:
   - Halaman publik (daftar formasi dan artikel materi) menggunakan konfigurasi `Cache-Control: s-maxage=3600, stale-while-revalidate=86400` di Vercel agar permintaan tidak membebani database secara berulang.
   - Koneksi database dari Vercel Serverless Functions menggunakan *connection pooling* (PgBouncer / Supabase Pooler) untuk mencegah kehabisan koneksi PostgreSQL saat ribuan peserta mengerjakan Tryout Akbar bersamaan.
3. **Aksesibilitas & Performa Perangkat**:
   - Skor Google Lighthouse Performance $\ge 90$ dan Accessibility $\ge 95$.
   - Gambar soal figural TIU dikompresi ke format WebP dan dimuat secara *lazy-loading* dengan indikator kerangka (*skeleton loader*).

---

## 7. Metrik Keberhasilan (KPI) & Roadmap Rilis

### 7.1 Key Performance Indicators (KPI)

- **Aktivasi**: $\ge 75\%$ pengguna baru memilih target formasi CPNS 2026 dan menyelesaikan minimal 1 Mini-Quiz dalam 24 jam pertama.
- **Penyelesaian Ujian**: Tingkat penyelesaian tryout (*Completion Rate*) $\ge 82\%$ dari seluruh sesi CAT yang dimulai.
- **Keandalan Sistem**: Tingkat keberhasilan auto-save jawaban $\ge 99{,}9\%$ dan waktu respons API rata-rata $< 200\text{ ms}$.

### 7.2 Tahapan Pengembangan (12 Minggu)

| Fase | Timeline | Fokus & Deliverables |
| :--- | :---: | :--- |
| **Fase 1: Foundation & CAT Core** | Minggu 1 – 4 | Setup proyek React + TypeScript + Vercel, autentikasi pengguna, database bank soal & materi TWK/TIU/TKP 2026, serta mesin ujian CAT SKD (110 soal, timer server, skoring otomatis). |
| **Fase 2: Smart Analytics & Formasi** | Minggu 5 – 8 | Pembangunan Dashboard Analisa Tryout (grafik radar sub-topik, analisa waktu per soal, pembahasan detail TKP poin 1–5) dan Direktori Formasi CPNS 2026 lengkap dengan filter jurusan serta fitur Pin Target Formasi. |
| **Fase 3: Tryout Akbar & Optimasi** | Minggu 9 – 12 | Fitur Tryout Akbar Nasional terjadwal, papan peringkat nasional & simulasi 3x kuota SKB, integrasi Upstash Redis untuk *high-concurrency auto-save*, serta audit performa dan aksesibilitas. |
