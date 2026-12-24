# Arsitektur Sistem & Spesifikasi Teknis: Sahabat CPNS

Dokumen ini menjabarkan arsitektur teknis, aliran data, strategi skalabilitas, keamanan, serta mode *local-first fallback* untuk platform **Sahabat CPNS**.

---

## 1. Gambaran Arsitektur Tingkat Tinggi

```mermaid
flowchart TB
    User["Client Browser / Mobile Web<br/>React 19 + TypeScript + Vite"] --> Edge["Vercel Edge Network<br/>CDN & ISR Cache"]

    Edge -->|"Static SPA & Assets"| SPA["SPA Modules<br/>Zustand + TanStack Query + Recharts + KaTeX"]
    Edge -->|"/api/formations, /api/materials<br/>(s-maxage=3600, SWR=86400)"| ApiRead["Vercel Serverless Functions<br/>(Read / Cached Catalogs)"]
    Edge -->|"/api/exam/*, /api/analytics/*"| ApiCore["Vercel Serverless Functions<br/>(Exam Engine & Analytics)"]

    ApiCore -->|"Real-time Answer Buffer<br/>(TTL: duration + 24h)"| Redis["Upstash Redis<br/>(Fallback: In-Memory Store Lokal)"]
    ApiCore -->|"PgBouncer / Supabase Pooler<br/>(Transaction Mode)"| DB[("PostgreSQL 16+<br/>(Prisma ORM)")]
    ApiRead -->|"Pooled Read / Edge Cache"| DB
    Cron["Vercel Cron<br/>(/api/cron/recalculate-rankings)"] -->|"Update Leaderboard & Rasio 3x SKB"| DB
```

---

## 2. Alur Siklus Hidup Ujian CAT SKD (Anti-Cheat & Auto-Save)

Keamanan ujian bergantung pada prinsip **Zero Key Exposure**: kunci jawaban (`is_correct`), bobot TKP (`score_weight`), dan pembahasan (`explanation`) tidak pernah keluar dari server selama sesi masih berstatus `IN_PROGRESS`.

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (Zustand + LocalStorage)
    participant API as Vercel API (/api/exam/*)
    participant R as Upstash Redis / Local Memory
    participant DB as PostgreSQL (Prisma)

    C->>API: POST /api/exam/start { packageId }
    API->>DB: Cek regulasi user (durasi 100/130 mnt) & cek sesi aktif
    alt Sesi aktif sudah ada (Refresh / Reconnect)
        API->>R: Ambil draft jawaban sementara dari Redis
        API-->>C: Return attemptId, serverEndTime, questions (tanpa kunci), savedDrafts
    else Sesi baru
        API->>DB: Insert exam_attempts (status=IN_PROGRESS, server_end_time=now+durasi)
        API->>R: Init hash/state sesi di Redis (TTL = durasi + 1 hari)
        API-->>C: Return attemptId, serverEndTime, questions (tanpa kunci)
    end

    loop Setiap klik jawaban / tandai ragu-ragu (Debounced ~300ms)
        C->>C: Simpan instan ke Zustand & localStorage
        C->>API: POST /api/exam/sync-answer { attemptId, questionId, option, isDoubtful, timeSpentSec }
        API->>R: HSET exam:attempt:{id}:answers questionId payload
        API-->>C: 200 OK { syncedAt, serverRemainingSec }
    end

    C->>API: POST /api/exam/submit { attemptId, clientAnswersFallback? }
    API->>API: Validasi waktu <= server_end_time + 5 detik toleransi
    API->>R: Ambil seluruh jawaban terbaru dari Redis
    API->>DB: Ambil kunci jawaban & bobot resmi dari question_options
    API->>API: Hitung skor TWK (+5/0), TIU (+5/0), TKP (1-5/0) & status PG per regulasi
    API->>DB: Transaksi atomik: upsert attempt_answers + update exam_attempts (SUBMITTED)
    API->>R: Hapus buffer sementara atau tandai locked
    API-->>C: 200 OK { scoreTwk, scoreTiu, scoreTkp, totalScore, isPassedPg }
```

### Mekanisme Pemulihan Koneksi & Batas Toleransi Waktu

1. **Sinkronisasi Jam Server (`server_end_time`)**:
   - Browser menghitung sisa waktu dari selisih `Date.parse(serverEndTime) - (Date.now() + serverClockOffsetMs)`. Mengubah jam sistem lokal pada perangkat tidak akan menambah waktu di server.
2. **Toleransi Latensi Pengiriman**:
   - `/api/exam/sync-answer` menolak pembaruan jika `serverNow > serverEndTime + 5_000 ms`.
   - `/api/exam/submit` tetap mengizinkan finalisasi setelah `serverEndTime` (untuk auto-submit), namun hanya menerima jawaban yang tersimpan sebelum batas `serverEndTime + 5_000 ms`.
3. **Dual Persistence saat Gangguan Jaringan**:
   - Saat koneksi terputus, seluruh jawaban tetap tersimpan di `localStorage` (`sahabat_cpns_attempt_{attemptId}`).
   - Ketika koneksi kembali atau halaman di-refresh, client melakukan *rehydrate* dari server + membandingkan `updatedAt` lokal dan mengirim jawaban yang belum tersinkronisasi sebelum `serverEndTime`.

---

## 3. Strategi Data, Connection Pooling & Caching

### 3.1 PostgreSQL & Connection Pooling (Prisma)

Mengikuti praktik terbaik Supabase & PostgreSQL untuk lingkungan *serverless*:

- **`DATABASE_URL`**: Mengarah ke *Transaction Pooler* (PgBouncer / Supabase Pooler port `6543`, `?pgbouncer=true&connection_limit=1`). Menghindari kehabisan koneksi saat ribuan *serverless function instances* berjalan bersamaan selama Tryout Akbar.
- **`DIRECT_URL`**: Mengarah ke koneksi langsung Postgres (port `5432`) khusus untuk `prisma migrate` dan DDL administratif.
- **Konvensi Skema**:
  - Seluruh nama tabel dan kolom menggunakan huruf kecil `snake_case` via `@map` dan `@@map`.
  - Seluruh timestamp menggunakan `timestamptz` (`@db.Timestamptz(6)`).
  - Seluruh kolom *foreign key* diindeks secara eksplisit (`@@index`) agar `JOIN` dan `ON DELETE CASCADE` tidak memicu *sequential scan*.
  - Indeks komposit disusun berdasarkan pola filter API (`equality` di kiri, `range/sort` di kanan).
  - Primary key menggunakan UUIDv7 terurut waktu (`uuid(7)`) agar *insert* pada tabel volume tinggi (`attempt_answers`, `exam_attempts`) terlokalisasi di ujung B-Tree tanpa fragmentasi indeks, sekaligus aman diekspos sebagai identifier JSON di API.

### 3.2 Caching Berlapis (*Multi-Layer Caching*)

| Data | Lapisan Cache | Kebijakan Cache | Justifikasi |
| :--- | :--- | :--- | :--- |
| **Direktori Formasi CPNS 2026** | Vercel Edge CDN | `s-maxage=3600, stale-while-revalidate=86400` | Data formasi jarang berubah per jam; pencarian berulang dilayani langsung di Edge `< 300ms`. |
| **Modul Materi & Cheatsheet** | Vercel Edge CDN | `s-maxage=3600, stale-while-revalidate=86400` | Konten kurikulum statis/kurasi admin. |
| **Jawaban Ujian Aktif** | Upstash Redis | Hash per `attemptId`, TTL = `durasi + 24 jam` | Menyerap ribuan write per detik tanpa membebani PostgreSQL saat ujian berlangsung. |
| **Peringkat Tryout Akbar & 3x SKB** | PostgreSQL Materialized/Snapshot + Redis Sorted Set | Dihitung ulang berkala via Vercel Cron / pasca-submit | Menghindari query agregasi berat setiap kali peserta membuka dashboard analisa. |

---

## 4. Arsitektur Keamanan & Row-Level Security (RLS)

1. **Pemisahan Payload Soal Ujian**:
   - DTO untuk endpoint `/api/exam/start` menggunakan tipe `SanitizedQuestion` yang secara eksplisit menghilangkan `isCorrect`, `scoreWeight`, dan `explanation`.
2. **Idempotency Submit**:
   - Endpoint `/api/exam/submit` memproses perubahan status `IN_PROGRESS -> SUBMITTED` di dalam transaksi database (atau kondisi `WHERE status = 'IN_PROGRESS'`) sehingga klik ganda atau retry jaringan tidak menghitung skor dua kali.
3. **Row-Level Security (RLS) PostgreSQL**:
   - Disertakan pada `prisma/sql/rls_and_constraints.sql` untuk lingkungan Supabase/Postgres:
     - Tabel publik (`exam_regulations`, `learning_topics`, `learning_materials`, `formations`, `exam_packages`) dapat dibaca pengguna terautentikasi/publik (kecuali `question_options.is_correct` & `score_weight` yang hanya diakses oleh `service_role` / backend server).
     - Tabel privat (`users`, `exam_attempts`, `attempt_answers`, `user_pinned_formations`, `user_material_bookmarks`, `mini_quiz_attempts`) dikunci dengan kebijakan RLS berbasis `auth.uid()` atau `current_setting('app.current_user_id')`.

---

## 5. Mode Lokal Siap Jalan (*Local-First Adapter Pattern*)

Agar proyek ini langsung dapat dijalankan, diuji, dan dikembangkan secara lokal tanpa memerlukan akun Supabase/PostgreSQL/Upstash Redis terlebih dahulu, lapisan API menggunakan **Repository & Cache Adapter**:

- **Cache Adapter (`api/_lib/cache.ts`)**:
  - Jika `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` terisi $\rightarrow$ gunakan klien `@upstash/redis`.
  - Jika kosong $\rightarrow$ otomatis beralih ke `InMemoryExamCache` dengan semantik Hash/Key + TTL yang identik.
- **Data Store Adapter (`api/_lib/repository.ts`)**:
  - Jika `DATABASE_URL` terisi dan driver Postgres/Prisma aktif $\rightarrow$ baca/tulis melalui `PrismaClient`.
  - Jika kosong (`LOCAL_FALLBACK=true` atau tanpa `DATABASE_URL`) $\rightarrow$ gunakan `LocalSeedRepository` yang memuat data regulasi KemenPAN-RB 2026, paket soal CAT lengkap (termasuk generator paket 110 soal realistis untuk uji beban & UI), materi SKD 2026, dan formasi CPNS 2026 dari `src/data/seed-data.ts`.

Pola ini memastikan seluruh kontrak API, mesin skoring server-side, validasi waktu, dan kalkulasi analitik 100% identik antara mode lokal dan mode produksi Vercel + PostgreSQL + Redis.
