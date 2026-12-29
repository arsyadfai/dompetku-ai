# Auth & Data Foundation — Pundira

**Baseline:** main `a089628` (UI + roadmap merged; 59/59 tests, lint, typecheck, build, desktop/mobile smoke, isolated CRUD, demo 12 mutations rejected). **Status:** Checkpoint A staging verification: Verified. Private workspace UI and multi-user financial data layer remain future checkpoints. 27 December 2026 WIB.

## 1. Keputusan dan batas pekerjaan

- Supabase Auth + managed PostgreSQL (dipilih pemilik); Next.js App Router 16.5.3 tetap. Vercel Hobby kandidat beta nonkomersial, belum deploy. Tidak gunakan Better Auth atau Clerk.
- Browser tidak mengakses tabel finansial secara langsung; Next Route Handlers memakai request-scoped Supabase client dengan JWT user dan RLS. Publishable key bukan rahasia; service-role/secret key tidak digunakan pada request pengguna, tidak pernah di browser/repository.
- Fase desain ini tidak mengubah kode, data, dependency atau konfigurasi produksi. Pertahankan card kotak, palet, logo, mode gelap, pagination dan UI. Landing page lengkap, OCR, Telegram, WhatsApp bukan scope.
- Prioritas: email/password + verifikasi/pemulihan sesuai PRD, Google OAuth opsional (pilot terbatas hanya dengan persetujuan). Default lokal-first untuk analisis; tidak kirim data finansial nyata ke Gemini unpaid.
- Tidak perlu VPS/n8n, ORM tambahan atau menulis sistem password sendiri untuk tahap awal.

## 2. Audit kode saat ini

| API | Metode | Kondisi saat ini | Target private mode |
|---|---|---|---|
| /api/transactions | GET, POST, PUT, DELETE | Global SQLite; agregat income/expense; mutation by id | Scope owner pada list, count, totals dan mutation. ID bukan otorisasi. |
| /api/budgets | GET, POST, PUT, DELETE | Unique category+month global; spending dari listTransactions() | Unique owner+category+month; spending hanya transaksi owner. |
| /api/goals | GET, POST, PUT, DELETE | Seluruh goal/contribution; delete cascade | Scope owner seluruh join, summary, CRUD dan cascade. |
| /api/goals/contributions | POST, PUT, DELETE | Goal id divalidasi; SQL by id/goal id | Owner derived from session; parent-child composite FK; update tidak pindah goal. |
| /api/analyze | POST | Global transactions/goals/budgets; panggilan Gemini bila key tersedia | Scope semua evidence; server local report, tanpa request eksternal untuk data nyata. |

Sumber: `src/lib/db.ts`, `src/lib/financial-precision.ts`, `src/lib/savings-goals.ts`, lima Route Handlers, `src/app/page.tsx`, `src/app/planning.tsx`. Semuanya saat ini mengandalkan data global dalam mode lokal; Vercel selalu demo-only lewat `isDemoOnly()`. **Rilis auth saja tidak cukup**, karena helper agregat SQLite juga global.

## 3. Session dan rute

- Gunakan `@supabase/supabase-js` + `@supabase/ssr`, lockfile terpin. Baca panduan Next yang terpasang sebelum implementasi. Server client baru per request, cookie SSR, `src/proxy.ts` untuk refresh token menurut dokumentasi Next 16; jangan andalkan proxy/redirect sebagai satu-satunya kontrol.
- Auth melalui server actions atau route handlers. `/login`, `/register`, `/auth/confirm` untuk email PKCE/verify sesuai template, `/auth/callback` bila OAuth dipilih, `/forgot-password`, `/reset-password`, POST logout. Redirect hanya ke path internal allowlist; tidak menerima URL arbitrer. Handle auth error generik.
- `/dashboard` server component memeriksa user terverifikasi sebelum render workspace client. `/` landing publik lengkap dikerjakan fase berikutnya; sementara route existing demo aman. `/demo` fixture-only dengan route API yang tidak menyentuh DB.
- `requireUser()` tiap handler privat memastikan token valid dengan `getClaims()`/ `getUser()`, bukan objek `getSession()` yang belum terverifikasi; check user/session aktif, user ID dari session, abaikan/tolak owner dari input. Error 401 untuk unauthenticated; 404 seragam jika ID tidak ada atau bukan milik user. Error tidak membocorkan detail DB.
- Server-only auth flow: uji HttpOnly, Secure pada HTTPS, SameSite=Lax, Path=/ sesuai flow; tidak menyimpan token di localStorage. Jangan memaksa HttpOnly pada browser SDK yang memerlukan akses token; jika perlu SDK browser, revisi threat model dahulu. Proteksi CSRF pada request mutasi cookie-auth melalui cek Origin/Host yang diizinkan, POST-only, tanpa CORS terbuka. CSP dan XSS review sebelum beta.
- Cache-Control private, no-store untuk response privat/auth; jangan statically prerender, gunakan global cache/data cache atau CDN untuk response user atau Set-Cookie. Tidak log password, JWT, cookie, email verifikasi atau payload finansial.
- Logout hapus cookie, cabut refresh session; access JWT Supabase yang sudah terbit dapat hidup sampai expiry. Untuk memenuhi requirement revoke PRD, verifikasi session_id + auth.uid pada auth.sessions dengan helper DB sempit di schema non-exposed (lihat docs sessions), dipanggil oleh RLS semua resource privat; validasi security-definer, search_path, grant terbatas, hanya boolean bagi caller, fail closed. Uji replay token setelah logout dan session revoked, bukan hanya redirect UI. Atur JWT expiry sesuai risiko dan refresh flow.
- SMTP produksi dan DNS/domain diperlukan untuk verifikasi/pemulihan publik; gunakan lokal Mailpit atau akun uji terbatas sampai konfigurasi email sah. Tidak ada credential di chat. Jangan membuka registrasi publik dengan email verification palsu/disabled.

## 4. Model data (migration versioned)

Pertahankan ID numerik supaya UI/API lama kompatibel. UUID user_id dari auth.users(id). Semua ID dan nominal yang keluar JSON harus representable: ID/amount BIGINT positif, maksimal 9007199254740991; tanggal DATE, created_at TIMESTAMPTZ. Parse kolom angka secara aman (teks/BigInt sebelum Number bila ada risiko). Gunakan transaksi DB untuk operasi multi-step.

| Tabel | Kolom inti / constraint |
|---|---|
| transactions | id bigint identity PK, user_id uuid NOT NULL, type income/expense, amount bigint, category (allowlist validation.ts), description trimmed 1..160, date DATE <= tanggal Asia/Jakarta saat write, created_at |
| monthly_budgets | id bigint identity PK, user_id uuid NOT NULL, category, amount bigint, month YYYY-MM valid, UNIQUE(user_id,category,month) |
| savings_goals | id bigint identity PK, user_id uuid NOT NULL, name trimmed 1..80, target_amount bigint, target_date DATE, created_at, UNIQUE(user_id,id) |
| savings_contributions | id bigint identity PK, user_id uuid NOT NULL, goal_id bigint NOT NULL, amount bigint, date DATE, note trimmed <=120, FK(user_id,goal_id) -> savings_goals(user_id,id) ON DELETE CASCADE |

FK owner ke auth.users; tentukan tindakan penghapusan akun (default restrict hingga flow ekspor/deletion disetujui, bukan delete data diam-diam). Index (user_id,date,id) transaksi, (user_id,month,category) budget, (user_id,target_date,id) goals, (user_id,goal_id,date,id) contributions. Non-null owner, immutable user_id dan relationship goal pada update; jangan membuat profile table sampai UI membutuhkannya. Semua kategori sesuai validation.ts.

## 5. RLS, database invariants dan data access

RLS pada 4 tabel: grant eksplisit hanya untuk authenticated yang perlu akses (anon tidak ada grant/policy). SELECT/DELETE USING owner; INSERT WITH CHECK owner; UPDATE USING owner **dan** WITH CHECK owner. Gate session aktif yang disebut di bagian 3 berlaku pada semua policy. Owner expression `(select auth.uid()) = user_id`; gunakan authenticated role dan jangan gunakan service_role pada operasi user. RLS bukan pengganti validasi bisnis.

- Query Next selalu menambahkan user_id dari verified session, bahkan saat RLS aktif; semua list/join/aggregate/CRUD scoped. Pakai Supabase client per request dengan token pengguna, bukan client module-level yang membawa session bersama.
- PostgREST dapat diakses langsung dengan JWT user; rules DB juga wajib melindungi invariant. CHECK type, amount, length, valid month; trigger tanggal WIB pada INSERT/UPDATE; FK composite, immutable keys. Grants minimal, review default grants, fungsi/RPC/views tidak mengakses data lintas user. Jangan expose tabel/function admin.
- Aggregate write guard yang sekarang berjalan di SQLite perlu setara di PostgreSQL. Mutasi transaksi (income, expense) dan contribution per goal harus atomik terhadap concurrency. Rancang SQL trigger/transaction dengan serialization per owner (atau per goal) dan perhitungan exact NUMERIC/BIGINT; jangan check di satu request lalu insert di request terpisah. Uji dua concurrent requests tepat di batas safe integer; satu harus ditolak bila gabungan overflow. Jika guard tidak bisa dibuktikan, larang direct mutation sampai mekanisme DB benar. Jangan hapus guard untuk memudahkan migrasi.
- Batas payload Data API default 1000 rows: jangan hanya .select() sekali untuk laporan seluruh riwayat. Implementasikan deterministic paging atau agregat RPC scoped user; hitung sebelum slicing 10/page UI. Jangan salah hitung karena truncation. Snapshot konsisten saat baca agregat/list; nilai total numeric diubah ke text/BigInt dan aman ke JSON. Preserve overflow behavior: list masih tampil jika satu agregat tidak aman, hasil invalid menjadi null/error, bukan clamp.
- Savings contribution bukan pengeluaran/transfer; status achieved lebih dulu, lalu late, lalu running; kontribusi setelah deadline tetap dihitung; progress >100% diperbolehkan. Arus kas kumulatif bukan saldo bank aktual. WIB dan period boundary tidak diubah.
- Response JSON bentuk lama tetap (transactions/totals; budget array spent/spendingError; goals/contributions; report/source), tanpa bocor owner/secret. Refactor pure financial helpers terpisah dari SQLite adapters; pertahankan baseline regression tests.

## 6. Demo, local, staging, migration

- Saat ini Vercel memaksa demo-only. **Jangan mengganti guard saat baru memasang auth.** Pertahankan demo fixture dan 12 mutation status 403, 5 periode local analysis; mode demo tidak import SQLite atau Supabase private repo. Demo API dipisahkan secara eksplisit dari API privat sebelum public beta; mode private staging explicit opt-in hanya sesudah gates lulus, config hilang/invalid fail closed. Jangan fallback ke database global pada error.
- Pilot: development/test/staging terpisah; database staging hanya data sintetis dari akun A dan B. Tidak memindahkan SQLite pengguna ke cloud tanpa persetujuan eksplisit. Untuk migration data lokal kelak: backup SQLite, owner mapping user terverifikasi, import terotorisasi, relasi/id mapping, jumlah+total cocok, sequence disesuaikan, rollback/restore diuji. Jangan menyentuh file data lokal normal.
- Env: NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY sesuai project; `.env.example` hanya placeholder. `PUNDIRA_PRIVATE_DATA_MODE=true` adalah opt-in eksplisit untuk jalur PostgreSQL privat di lingkungan non-demo; jika tidak disetel, aplikasi mempertahankan SQLite legacy. Demo/Vercel guard tetap menang dan konfigurasi Supabase yang hilang atau invalid gagal tertutup. SMTP/OAuth dikelola pada provider. Tidak commit DATABASE_URL, credential atau secret.
- Data nyata tetap tidak dikirim ke provider eksternal. Mode opsional saran Gemini pada development privat memakai prompt hipotetis yang sama untuk semua akun; hasil generik dicocokkan dengan bukti lokal. Cache per proses 24 jam, satu slot permintaan per hari WIB dengan reservasi file atomik yang bertahan ketika server lokal restart, cooldown 5 menit jika gagal, pustaka generik Gemini Flash-Lite yang tervalidasi sebagai fallback tersimpan; sumber UI dibedakan. Demo/production tidak dapat memanggil Gemini. Pastikan proyek API Free sebelum pengujian live; tidak ada aktivasi billing.

## 7. Tahapan implementasi (satu task Codex per checkpoint)

A. **PoC:** buat branch dari main terbaru, Supabase staging/project test (owner memasukkan credential lewat env privat), schema migration minimal, auth SSR, email verification/recovery sandbox, sesi refresh/logout, RLS test A/B/anon. Tidak sentuh guard Vercel.
   - **Status (27 Desember 2026): Verified in staging for the implemented Checkpoint A scope.** The staging QA run on commit `9ebd9a9` passed 76/76 tests, with 0 failures and 0 skipped tests. Coverage included signup for users A/B, SSR cookies, recovery callback and HMAC marker, marker tampering/expiry/session-mismatch rejection, replay denial, password update and login with the new password, refresh/logout, and RLS isolation. Dot verified both staging migrations against Git and removed the two remaining dummy accounts. The staging database was confirmed to contain 0 accounts, 0 sessions, and 0 QA records. No financial schema was migrated and the demo/Vercel guard was unchanged. Login/register/reset UI and the private financial data layer remain subsequent checkpoints.
   - **Staging QA note (27 Desember 2026):** The server-side recovery marker is signed with the dedicated `PUNDIRA_RECOVERY_MARKER_SECRET`, bound to `sub`, `session_id`, and expiry; recovery is not identified by AMR. Keep the secret separate from Supabase keys and never log it. `admin.generateLink` exercised the verification and recovery callbacks but does not send email, so real SMTP delivery remains untested. The reset-password server action through the real UI has not received end-to-end coverage and remains a release gate. Applied staging migrations verified by Dot against Git include `20261226212825_auth_poc_records.sql`, `20261227080302_password_recovery_markers.sql`, and B1 migration `20261227104341_financial_data_foundation.sql`; do not run `db push` or reapply them.
B. **Data layer:** migrations semua tabel, policies/grants/constraints, helpers dan API per-resource, concurrency/precision test. Jangan frontend redesign. Preserve contract dan demo.
   - **Checkpoint B1 (27 Desember 2026): Verified in staging.** Migration `20261227104341_financial_data_foundation.sql` adds only the four PostgreSQL financial tables; SQLite and existing financial data were untouched. Dot reports 52/52 SQL checks and live Data API tests passed. Coverage includes `GENERATED ALWAYS`, column grants, ownership/RLS, finite date bounds, composite goal ownership/cascade, overflow and concurrent multi-row writes. The direct API test is restricted to the declared staging project and admin-marked dummy accounts. B1 did not modify SQLite or the demo guard. Do not run `db push` or reapply the staging migration.
   - **Checkpoint B2 (27 Desember 2026): Verified in staging.** Financial API routes use a request-scoped Supabase SSR client only when `PUNDIRA_PRIVATE_DATA_MODE=true`; both verified claims and `getUser()` must agree on the authenticated user/session before RLS-backed operations. Queries also scope by the verified user ID, page deterministically by immutable ID with a maximum-ID watermark, and preserve the existing JSON contracts. BigInt is used for transaction and budget aggregates; unsafe aggregate values are returned as `null` with the existing error field while readable rows/budgets remain available. Analysis is generated locally from the selected period and current server-calculated goal/contribution facts; real financial data is not sent to Gemini. SQLite remains the default legacy path, and the demo/Vercel guard was not changed. Local verification passed: 80 tests passed and 2 Auth staging tests were skipped because staging credentials were absent; lint, TypeScript, production build, and `git diff --check` passed. Dot reports 39/39 live HTTP checks passed, including A/B/anonymous access and deterministic pagination across 1,002 transactions. No B2 schema change was made.
C. **Auth workspace:** halaman login/register/reset + dashboard server protection, error/loading/empty, logout, no-cache, integrasi demo terpisah. Test UI desktop/mobile.
D. **Review gate:** push branch, tidak merge sendiri; reviewer menguji diff, SQL policies, auth, API regression, database restoration, deployment staging. Public beta belum diizinkan. Fase landing/launch menyusul.

## 8. Acceptance criteria

- Existing 59 tests tetap hijau; lint, typecheck, build, git diff --check; tambah SQL RLS/constraint tests + HTTP/browser integration.
- User A/B keduanya valid: CRUD sendiri berhasil; A tidak melihat, mengubah, menghapus B (termasuk forged user_id, target ID B untuk contribution, budget uniqueness, aggregate/report/analyst). Uji anon/invalid/revoked token, direct Data API, every mutation/endpoint, tidak ada ID leak. Confirm response 401/404/RLS denial; data B tetap utuh.
- Uji session refresh, logout replay, email valid/invalid/reset, CSRF, redirect target, no-store/cache antar dua user, key tidak di client bundle/logs. Rate limit login diuji di staging.
- Uji safe integer boundary, concurrent writes, >1000 rows, contribution tidak mengubah arus kas, date WIB, periode dan ledger running balance, goal cascade scoped.
- Demo read-only tetap lulus; data private gagal tertutup ketika env/config tidak lengkap dan tidak ada panggilan Gemini untuk data nyata. Smoke pada desktop/mobile dan dua akun.
- Dokumentasikan commit, test evidence, known issues, migration/rollback/backup. No-go bila satu critical/high auth/privacy/integrity case gagal.

## Referensi resmi

- https://supabase.com/docs/guides/auth/server-side/creating-a-client
- https://supabase.com/docs/guides/auth/sessions
- https://supabase.com/docs/guides/auth/signout
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/auth/managing-user-data
- https://supabase.com/docs/reference/javascript/select
- https://ai.google.dev/gemini-api/terms
