# Architecture — Pundira

- **Status:** catatan arsitektur dan keputusan terbuka
- **Baseline:** 24 Desember 2026

## 1. Arsitektur yang diketahui saat ini

```text
Browser
  |
  v
Next.js App Router
  |-- UI pages/components (React + TypeScript + Tailwind)
  |
  v
Next.js Route Handlers (src/app/api/)
  |-- validation and business rules
  |-- data access
  |-- financial aggregation
  |-- Gemini REST API call (server-side)
  |
  +--> SQLite via node:sqlite (current local setup)
  |
  +--> Gemini API (shared server-side API key)
```

Stack yang diketahui:
- Next.js 16.5.3 App Router
- React + TypeScript + Tailwind CSS
- Route Handlers
- Node 22 `node:sqlite`
- Gemini REST API
- pnpm

Verifikasi versi terhadap `package.json` dan lockfile sebelum memperbarui dokumen ini.

## 2. Batas arsitektur yang wajib

- Browser tidak boleh mengakses database secara langsung.
- Browser tidak boleh menerima Gemini API key.
- Server menghitung angka keuangan; AI hanya menghasilkan interpretasi/rekomendasi berbasis fakta terverifikasi.
- Semua endpoint privat wajib memvalidasi sesi dan ownership resource.
- Semua query privat harus dibatasi pada user yang terautentikasi.
- Perhitungan nominal harus menjaga integer precision.
- Business timezone adalah `Asia/Jakarta`.

## 3. Risiko arsitektur saat ini

SQLite berbasis filesystem lokal tidak boleh dianggap sebagai database production yang persisten pada platform serverless atau multi-instance. File lokal dapat bersifat ephemeral, tidak dibagi antar instance, atau tidak cocok untuk concurrency/backup yang dibutuhkan.

Karena itu:
- Jangan deploy aplikasi publik multi-user dengan asumsi SQLite lokal otomatis aman.
- Jangan migrasi sebelum hosting dan database dipilih.
- Buat proof-of-concept untuk koneksi, migrations, pooling, backup, dan restore.

## 4. Target arsitektur konseptual

```text
Browser
  |
  v
HTTPS / Hosting platform
  |
  v
Next.js application
  |-- Authentication / session validation
  |-- Authorization + per-user ownership
  |-- Route handlers
  |-- Financial domain services
  |-- AI gateway (quotas, limits, budget guard)
  |
  +--> Managed persistent database
  |
  +--> Gemini API (server-side only)
  |
  +--> Monitoring / error reporting
```

Target database dan hosting masih **Decision needed**. Managed PostgreSQL adalah kandidat, bukan keputusan final.

## 5. Domain boundaries yang disarankan

Jangan melakukan refactor besar tanpa kebutuhan. Saat fitur public-readiness dikerjakan, pertahankan pemisahan logis:
- Authentication/session.
- User and ownership.
- Transactions.
- Budgets.
- Savings goals and contributions.
- Financial reporting/aggregation.
- AI analysis gateway.
- Operational telemetry.

## 6. Data ownership model

Setelah multi-user diterapkan, setiap resource privat harus memiliki owner yang jelas, misalnya `user_id`.

Aturan:
- Owner berasal dari sesi terverifikasi, bukan input klien.
- Read/update/delete harus memeriksa owner dalam query atau transaksi otorisasi yang aman.
- ID resource yang valid tidak berarti user berhak mengaksesnya.
- Tes cross-user wajib ada untuk tiap resource.

## 7. Database migration principles

- Gunakan migration versioned dan dapat diulang secara aman sesuai tooling yang dipilih.
- Backup sebelum migrasi data.
- Uji migrasi pada salinan data.
- Verifikasi jumlah record dan relasi setelah migrasi.
- Siapkan rollback atau recovery plan.
- Jangan mengubah business semantics ketika mengganti database.

## 8. Observability

Minimum:
- Health endpoint/check.
- Structured application logs.
- Request ID/correlation ID.
- Error tracking.
- Latency dan status endpoint.
- AI usage/cost telemetry.
- Alert untuk error rate dan batas biaya.

Hindari logging password, session token, API key, atau isi keuangan sensitif.
