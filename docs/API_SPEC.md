# Spesifikasi Kontrak API (Vercel Serverless Functions) — Sahabat CPNS

Semua endpoint berjalan di bawah prefix `/api/*`. Kontrak tipe TypeScript didefinisikan di [src/types/api.ts](../src/types/api.ts) dan divalidasi di runtime menggunakan `zod`.

---

## Konvensi Umum

- **Format Payload**: `application/json; charset=utf-8`
- **Format Error Standar**:
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Deskripsi kesalahan yang ramah pengembang/pengguna",
      "details": {}
    }
  }
  ```
- **Kontrol Cache**:
  - Endpoint sesi ujian & analitik (`/api/exam/*`, `/api/analytics/*`, `/api/profile/*`): `Cache-Control: no-store`.
  - Endpoint katalog publik (`/api/formations`, `/api/materials`, `/api/regulations`): `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400`.
- **Mode Lokal**: Tanpa `DATABASE_URL` atau kredensial Redis, seluruh endpoint otomatis berjalan memakai `LocalSeedRepository` + `InMemoryExamCache`.

---

## 1. Epic 1 — Regulasi & Kalibrasi Jalur Seleksi

### `GET /api/regulations`
Mengambil daftar parameter ambang batas (*passing grade*) dan durasi ujian KemenPAN-RB 2026 yang aktif dari tabel `exam_regulations`.
- **Query**: `?fiscalYear=2026` (opsional, default `2026`)
- **Response `200 OK`**:
  ```json
  {
    "fiscalYear": 2026,
    "regulations": [
      {
        "id": "019488a0-0002-7000-8000-000000000001",
        "fiscalYear": 2026,
        "track": "UMUM",
        "label": "Jalur Umum (Reguler)",
        "durationMinutes": 100,
        "totalQuestions": 110,
        "pgTwk": 65,
        "pgTiu": 80,
        "pgTkp": 166,
        "pgTotalMin": null,
        "isActive": true
      }
    ]
  }
  ```

### `PATCH /api/profile/track`
Menyimpan jalur pendaftaran pelamar pada profil dan langsung mengkalibrasi regulasi ujian yang berlaku.
- **Request Body**:
  ```json
  {
    "userId": "019488a0-0001-7000-8000-000000000001",
    "selectedTrack": "DISABILITY_NETRA",
    "educationLevel": "D4_S1",
    "major": "S-1 Teknik Informatika"
  }
  ```
- **Response `200 OK`**: Mengembalikan `selectedTrack`, `appliedRegulation` (misal durasi otomatis berubah menjadi `130` menit untuk `DISABILITY_NETRA`), dan `onboardingCompleted: true`.

---

## 2. Epic 2 — Modul Materi SKD 2026

### `GET /api/materials`
Mengambil struktur kurikulum 2026 (TWK, TIU, TKP), daftar modul materi, dan *cheatsheet*.
- **Query**: `?category=TIU` (opsional: `TWK | TIU | TKP`), `?topicSlug=tiu-verbal-induktif` (opsional)
- **Response `200 OK`**: `{ topics: LearningTopicRecord[], materials: LearningMaterialRecord[] }`.

---

## 3. Epic 3 — Simulasi Tryout CAT SKD (Anti-Cheat & Auto-Save)

### `POST /api/exam/start`
Memulai sesi tryout baru atau memulihkan (*resume*) sesi `IN_PROGRESS` yang terputus akibat refresh browser / gangguan jaringan.
- **Request Body**:
  ```json
  {
    "packageId": "019488a0-0005-7000-8000-000000000001",
    "userId": "019488a0-0001-7000-8000-000000000001"
  }
  ```
- **Response `200 OK`** *(catatan keamanan: tidak memuat `isCorrect`, `scoreWeight`, maupun `explanationMarkdown`)*:
  ```json
  {
    "attemptId": "019488a0-...",
    "packageId": "019488a0-0005-7000-8000-000000000001",
    "packageTitle": "Tryout CAT SKD 2026 — Paket Mandiri 01",
    "mode": "MANDIRI",
    "status": "IN_PROGRESS",
    "appliedTrack": "UMUM",
    "durationMinutes": 100,
    "startedAt": "2026-08-01T02:00:00.000Z",
    "serverEndTime": "2026-08-01T03:40:00.000Z",
    "serverNow": "2026-08-01T02:00:00.000Z",
    "resumed": false,
    "regulation": {
      "label": "Jalur Umum (Reguler)",
      "pgTwk": 65,
      "pgTiu": 80,
      "pgTkp": 166,
      "pgTotalMin": null
    },
    "questions": [
      {
        "id": "019488a0-0010-7000-8000-000000000001",
        "questionNumber": 1,
        "category": "TWK",
        "topicSlug": "twk-integritas",
        "topicName": "Integritas",
        "subTopicTag": "studi_kasus_integritas",
        "questionText": "...",
        "imageUrl": null,
        "options": [{ "key": "A", "text": "..." }]
      }
    ],
    "savedAnswers": []
  }
  ```

### `POST /api/exam/sync-answer`
Menyimpan jawaban peserta, status ragu-ragu, dan durasi pengerjaan per soal ke Upstash Redis (atau `InMemoryExamCache` saat lokal) secara *real-time* (dipanggil *debounced* oleh client).
- **Request Body**:
  ```json
  {
    "attemptId": "019488a0-...",
    "questionId": "019488a0-0010-7000-8000-000000000001",
    "questionNumber": 1,
    "option": "A",
    "isDoubtful": false,
    "timeSpentSec": 42
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "attemptId": "019488a0-...",
    "questionId": "019488a0-0010-7000-8000-000000000001",
    "syncedAt": "2026-08-01T02:01:12.000Z",
    "serverRemainingSec": 5928,
    "storageBackend": "memory"
  }
  ```
- **Error `409 / 410`**: `EXAM_EXPIRED` jika melewati `server_end_time + 5 detik` toleransi jaringan, atau `ATTEMPT_ALREADY_SUBMITTED`.

### `POST /api/exam/submit`
Mengunci sesi ujian, mengambil seluruh jawaban dari Redis (digabung dengan `fallbackAnswers` opsional apabila offline sebelum timeout), menghitung skor resmi di server (`TWK +5/0`, `TIU +5/0`, `TKP 1-5/0`), memvalidasi *passing grade* sesuai regulasi jalur pelamar, dan menyimpan permanen ke PostgreSQL.
- **Request Body**:
  ```json
  {
    "attemptId": "019488a0-...",
    "fallbackAnswers": []
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "attemptId": "019488a0-...",
    "status": "SUBMITTED",
    "submittedAt": "2026-08-01T03:35:00.000Z",
    "appliedTrack": "UMUM",
    "scoreTwk": 110,
    "scoreTiu": 135,
    "scoreTkp": 192,
    "totalScore": 437,
    "maxScores": { "twk": 150, "tiu": 175, "tkp": 225, "total": 550 },
    "passingGradeCheck": {
      "pgTwk": 65,
      "pgTiu": 80,
      "pgTkp": 166,
      "pgTotalMin": null,
      "isPassedTwk": true,
      "isPassedTiu": true,
      "isPassedTkp": true,
      "isPassedTotal": true,
      "isPassedPg": true
    },
    "answeredCount": 110,
    "totalQuestions": 110,
    "totalTimeSpentSec": 5420
  }
  ```

---

## 4. Epic 4 — Smart Analytics Dashboard

### `GET /api/analytics/[attemptId]`
Mengembalikan seluruh data analitik pasca-ujian dalam satu respons terstruktur agar dashboard ter-render $< 1{,}5$ detik.
- **Query**: `?filter=ALL|WRONG|UNANSWERED|TKP_BELOW_5` (opsional, default `ALL`)
- **Response `200 OK`**:
  - `attempt`: Ringkasan skor & status PG.
  - `topicBreakdown[]`: Akurasi per sub-materi + status (`OPTIMAL` $\ge 80\%$, `PERLU_LATIHAN` $60\%–79\%$, `PRIORITAS_BELAJAR` $< 60\%$) + `recommendedMaterialPath`.
  - `timeStats`: Perbandingan rata-rata detik/soal tiap subtes terhadap ideal `54.5` detik/soal + daftar Top 5 `slowestQuestions`.
  - `ranking3x[]`: Simulasi perankingan & peluang batas `3 * quota` SKB terhadap formasi yang di-pin oleh pengguna.
  - `answers[]`: Pembahasan interaktif; khusus TKP mengurutkan opsi dari bobot `5 -> 1` beserta `rationale` psikologis/regulasi tiap pilihan.

---

## 5. Epic 5 — Direktori & Pin Formasi CPNS 2026

### `GET /api/formations`
Pencarian formasi multi-kriteria dengan dukungan Edge Cache ISR (`s-maxage=3600, stale-while-revalidate=86400`).
- **Query**:
  - `edu`: `SMA_SMK | D3 | D4_S1 | S2`
  - `major`: pencarian substring jurusan (mis. `Teknik Informatika`)
  - `institution`: pencarian nama/kode instansi (mis. `Kementerian`)
  - `institutionType`: `KEMENTERIAN | LEMBAGA | PEMDA_PROV | PEMDA_KAB_KOTA`
  - `type`: `UMUM | CUMLAUDE | DIASPORA | DISABILITAS | PUTRA_PAPUA`
  - `province`: nama provinsi
  - `salaryMin`, `salaryMax`: rentang penghasilan (Rupiah)
  - `sortBy`: `tightening_desc | tightening_asc | quota_desc | salary_desc`
  - `page`, `limit` (default `page=1, limit=20`)

### `POST /api/formations/pin` & `DELETE /api/formations/pin`
Menetapkan atau menghapus target formasi pelamar (maksimal 1 Formasi Utama + 2 Formasi Pembanding).
- **POST Body**: `{ userId?, formationId, isPrimary? }`
- **DELETE Query / Body**: `?formationId=...&userId=...`
