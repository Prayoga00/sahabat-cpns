# Sahabat CPNS — Spesifikasi Produk, Skema Prisma & Template API Lokal

Platform Persiapan, Simulasi CAT & Analisa Formasi CPNS 2026 berbasis React (TypeScript), Vercel Serverless Functions, PostgreSQL (Prisma), dan Upstash Redis dengan mode *local-first fallback* agar langsung siap dijalankan dan diuji tanpa kredensial eksternal.

## Struktur Direktori

- [docs/PRD.md](docs/PRD.md) — Product Requirements Document lengkap (Epic 1–5, KPI, Roadmap 12 minggu).
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Arsitektur sistem, aliran anti-cheat CAT, strategi pooling & caching, serta adapter lokal.
- [docs/API_SPEC.md](docs/API_SPEC.md) — Kontrak endpoint Vercel Serverless Functions (`/api/*`).
- [prisma/schema.prisma](prisma/schema.prisma) — Skema database PostgreSQL (UUIDv7, `snake_case`, indeks FK & komposit, `timestamptz`).
- [prisma/sql/rls_and_constraints.sql](prisma/sql/rls_and_constraints.sql) — `CHECK` constraints, indeks GIN array jurusan, dan kebijakan Row-Level Security (RLS).
- [prisma/seed.ts](prisma/seed.ts) — Script seeding PostgreSQL dari [src/data/seed-data.ts](src/data/seed-data.ts).
- [src/types/](src/types/) — Kontrak tipe TypeScript domain dan payload API.
- [api/](api/) — Template Vercel Serverless Functions (`/api/exam/*`, `/api/analytics/[attemptId]`, `/api/formations/*`, `/api/materials`, `/api/regulations`, `/api/profile/track`).

## Menjalankan & Memvalidasi Secara Lokal

```bash
npm install
cp .env.example .env
npm run prisma:validate
npm run prisma:generate
npm run typecheck
npm test
```

Untuk menjalankan server API lokal (menggunakan `LocalSeedRepository` + `InMemoryExamCache` secara otomatis bila `DATABASE_URL` & Redis belum diisi):

```bash
npm run dev:api
# Uji endpoint health:
curl http://localhost:3001/api/health
```

## Menghubungkan ke PostgreSQL / Supabase & Upstash Redis

1. Salin `.env.example` menjadi `.env`.
2. Isi `DATABASE_URL` (PgBouncer / Supabase Transaction Pooler), `DIRECT_URL` (Session port 5432), dan atur `LOCAL_FALLBACK="false"`.
3. Opsional: isi `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` untuk *real-time auto-save* di Upstash Redis.
4. Jalankan migrasi dan seed:

```bash
npx prisma migrate dev --name init
npm run prisma:seed
```
