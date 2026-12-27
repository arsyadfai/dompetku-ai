# Roadmap — Pundira Public Launch

- **Baseline:** 27 Desember 2026 (WIB)
- **Strategi:** selesaikan beta nonkomersial yang aman; fitur baru Smart Capture masuk pasca-beta.
- **Rule:** fase berikutnya dimulai setelah exit criteria fase sebelumnya terpenuhi.

## Status awal berdasarkan konteks proyek

- [x] Fitur inti transaksi, anggaran, tujuan tabungan, dan analisis AI telah dikembangkan.
- [x] Aturan bisnis kontribusi tabungan dan tanggal Asia/Jakarta telah diterapkan.
- [x] Presisi agregat dan overflow handling telah diperbaiki.
- [x] Baseline awal: 48 automated tests dilaporkan lulus.
- [x] Branch `ui/pundira-square-refinement` pada `1333fe1c` diverifikasi 59/59 tests, typecheck, lint file yang berubah, build, dan demo mobile 375px (termasuk dark mode/pagination). Ini bukan klaim QA penuh atau status main.
- [x] Main pada `e156e4f` memuat sembilan dokumen asli; UI dan demo masih terpisah di draft PR #1. Perubahan main sejak titik cabang hanya dokumen baru, tidak bertumpang tindih dengan file UI.
- [x] Lint, typecheck, build, dan diff check terakhir dilaporkan lulus.
- [ ] Browser QA desktop/mobile.
- [x] Commit/push dokumen dan UI terverifikasi di GitHub.
- [x] Integrasi UI dan roadmap ke main `a089628` (PR #1 merged; exact tree QA), 59/59 tests, lint, typecheck, build, demo 7 halaman pada 320/375/768/1440px, CRUD lokal database sintetis, 12 mutasi demo 403. QA produksi/multi-user belum dilakukan.
- [ ] Autentikasi dan isolasi data multi-user.
- [ ] Keputusan hosting dan database produksi.
- [ ] AI quota/cost protection.
- [ ] Landing page publik `/` — Planned; dikerjakan setelah fondasi keamanan, autentikasi, isolasi data, dan deployment siap.
- [ ] Deployment production dan soft launch.

## Phase 0 — Dokumentasi dan baseline

**Tujuan:** mengunci kebutuhan, keputusan, dan status proyek.

- [x] Simpan dokumen ini ke `docs/`.
- [ ] Cocokkan status dokumen dengan kode terbaru.
- [ ] Pastikan semua perubahan lokal sudah commit dan push.
- [x] Catat baseline `package.json`: Next.js 16.5.3, React 19.3.1, pnpm 10.27.0; runtime Node yang mendukung `node:sqlite` dan strip-types perlu diverifikasi di target (baseline Node 22). `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `git diff --check`.
- [ ] Buat daftar known issues.

**Exit criteria:** dokumen menjadi acuan; status Git diketahui; tidak ada perubahan yang hilang.

## Phase 1 — Browser QA dan UX

**Tujuan:** memastikan aplikasi benar-benar dapat digunakan melalui browser.

- [ ] Jalankan aplikasi dengan database uji terpisah.
- [ ] QA desktop: dashboard, transaksi, anggaran, tujuan, kontribusi, analisis.
- [ ] QA mobile: layout, navigasi, tabel/list, modal, form, overflow horizontal.
- [ ] Uji loading, empty, error, success, validasi, dan refresh halaman.
- [ ] Uji tanggal Asia/Jakarta dan batas periode.
- [ ] Uji keyboard navigation dan label dasar aksesibilitas.
- [ ] Catat screenshot, langkah reproduksi, expected/actual, dan severity.

**Exit criteria:** tidak ada blocker UX/data integrity; bug lain dicatat dan diprioritaskan.

## Phase 2 — Desain autentikasi dan isolasi data

**Tujuan:** menjadikan aplikasi aman untuk banyak pengguna.

- [x] Pemilik memilih Supabase Auth + PostgreSQL. Desain awal, matriks API dan ownership: [AUTH-DATA-DESIGN.md](AUTH-DATA-DESIGN.md). PoC, review dan verifikasi masih pending.
- [ ] Rancang tabel user/session dan lifecycle akun.
- [ ] Rancang user ownership pada semua data privat, termasuk relasi goal/contribution.
- [ ] Audit setiap Route Handler untuk autentikasi, otorisasi, dan ownership.
- [ ] Rancang test matrix IDOR/cross-user access untuk semua endpoint.
- [ ] Rancang skenario rate limit login, session expiry, logout, dan invalid session.
- [ ] Inventarisasi endpoint privat yang masih memakai global data scope dan tentukan perbaikannya.

**Exit criteria desain:** model ownership, matriks API, lifecycle akun/sesi, dan skenario negatif terdokumentasi. Implementasi serta tes lintas pengguna menjadi gate Phase 4; tidak boleh membuka akses nyata sebelum lulus.

## Phase 3 — Keputusan dan persiapan infrastruktur

**Tujuan:** memilih target runtime dan persistence sebelum migrasi.

- [ ] Validasi Vercel untuk Next.js dan beta nonkomersial (Hobby hanya nonkomersial; evaluasi plan/alternatif jika komersial).
- [ ] Validasi Supabase managed PostgreSQL + Auth, pooling, batas layanan, SMTP produksi dan backup/restore. Keputusan dicatat setelah PoC.
- [ ] Verifikasi dukungan runtime Node dan kebutuhan Next.js.
- [ ] Rancang migrasi SQLite ke database produksi bila diperlukan.
- [ ] Pisahkan development, test, staging, production.
- [ ] Rancang backup, restore, connection pooling, dan migration process.

**Exit criteria:** keputusan tercatat di `DECISIONS.md`; proof-of-concept deployment/database berhasil.

## Phase 4 — Implementasi production data layer

**Tujuan:** memastikan data persisten dan aman di production.

- [ ] Implementasikan database produksi dan migrations.
- [ ] Migrasikan repository/data access tanpa mengubah aturan bisnis.
- [ ] Implementasikan auth server-side, user scoping pada setiap query dan RLS PostgreSQL; uji user A/B dan anonymous termasuk akses langsung endpoint. Pertahankan demo terpisah dan fail-closed.
- [ ] Uji transaksi, anggaran, tujuan, kontribusi, periode, overflow, session expiry, logout, invalid session, rate limit login dan pemulihan akun.
- [ ] Uji backup dan restore.
- [ ] Uji concurrent requests dan transaksi database yang relevan.

**Exit criteria:** seluruh tes integrasi dan acceptance data lulus di staging.

## Phase 5 — AI safety, quota, dan cost control

**Tujuan:** melindungi API key dan biaya saat pengguna publik bertambah.

- [ ] Pastikan key hanya di server; AI eksternal untuk data nyata default off. Analisis lokal tetap tersedia. Gemini unpaid tier hanya data fiktif/non-sensitif.
Kontrol berikut wajib sebelum AI eksternal aktif untuk data nyata; bila provider dinonaktifkan, buktikan tidak ada panggilan eksternal dan fallback lokal berfungsi.

- [ ] Rate limit per user dan IP.
- [ ] Terapkan kuota per user dan global.
- [ ] Terapkan budget threshold/circuit breaker.
- [ ] Tambahkan timeout, response validation, dan error handling.
- [ ] Logging usage tanpa menyimpan data sensitif yang tidak diperlukan.
- [ ] Uji abuse, request berulang, provider timeout, dan quota exhaustion.

**Exit criteria:** analisis lokal lulus; AI eksternal untuk data nyata tetap nonaktif sampai provider dan pemrosesan yang sesuai serta kontrol biaya teruji.

## Phase 6 — Production readiness

- [ ] Privacy Policy dan Terms.
- [ ] HTTPS, domain, production secrets.
- [ ] Monitoring, error tracking, dan health checks.
- [ ] Backup otomatis dan restore drill.
- [ ] Security review dan dependency review.
- [ ] Smoke test end-to-end di staging.
- [ ] Dokumentasikan rollback dan incident response.

**Exit criteria:** acceptance criteria keamanan, data, operasional dan privasi terpenuhi. Acceptance criteria landing page menjadi gate Phase 7 sebelum peluncuran.

## Phase 7 — Landing page publik

**Status: Planned.** Fase ini dimulai setelah Phase 2 autentikasi dan isolasi data, Phase 3 keputusan infrastruktur, Phase 4 data layer production, Phase 5 AI safety, dan Phase 6 production readiness lulus exit criteria. Landing page tidak menggantikan atau mendahului fondasi tersebut.

- [ ] Jadikan `/` landing page publik yang tidak memerlukan login.
- [ ] Tambahkan hero identitas Pundira dengan tagline `Understand your money. Plan your future.`
- [ ] Tambahkan CTA menuju `/register` dan `/login` setelah rute autentikasi benar-benar tersedia; `/demo` read-only data fiktif dengan label jelas.
- [ ] Jelaskan transaksi, anggaran, target tabungan, dan AI financial insights dengan klaim yang telah diverifikasi.
- [ ] Gunakan screenshot UI aktual bila tersedia; jika belum ada screenshot QA yang layak, tunda preview tersebut.
- [ ] Tambahkan cara kerja, FAQ, footer, Privacy Policy, dan Terms setelah konten serta rute kebijakan disetujui.
- [ ] Verifikasi responsive desktop/mobile, metadata, akses publik, dan tautan.

**Exit criteria:** landing page dan CTA berfungsi; klaim tidak mendahului implementasi; rute privat tetap diproteksi autentikasi; tautan kebijakan mengarah ke halaman aktual yang disetujui.

## Phase 8 — Soft launch

- [ ] Buka untuk kelompok pengguna terbatas.
- [ ] Pantau error, latensi, penggunaan AI, dan biaya.
- [ ] Kumpulkan feedback dan prioritaskan bug.
- [ ] Jangan menambah fitur baru selama stabilisasi kecuali diperlukan untuk blocker.

**Exit criteria:** stabil selama periode observasi yang disepakati dan tidak ada issue kritis.

## Phase 9 — Public launch

- [ ] Buka akses publik.
- [ ] Pantau metrik dan biaya secara rutin.
- [ ] Jalankan backup dan pemeriksaan keamanan berkala.
- [ ] Tinjau feedback untuk menentukan iterasi berikutnya.

## Phase 10 — Smart Capture (iterasi sesudah public launch; desain dapat dipersiapkan setelah beta stabil)

- [ ] OCR struk di web: draft merchant/tanggal/total/kategori; validasi/konfirmasi manual; tidak menyimpan foto permanen secara default.
- [ ] Tes receipt blur, parsing salah, nominal rupiah, tanggal WIB, duplikat dan retry, cross-user, serta cancel tanpa transaksi.
- [ ] Telegram: satu bot, linking akun dengan kode sekali pakai, webhook secret, private chat, unlink; pipeline draft dan konfirmasi yang sama.
- [ ] Ukur biaya/latency OCR server dan tetapkan limit sebelum aktivasi.
- [ ] Evaluasi WhatsApp Cloud API resmi hanya setelah Telegram stabil (biaya dan proses onboarding terpisah).

**Exit criteria:** transaksi hanya tercatat setelah konfirmasi pemilik; akurasi dan duplikasi diuji; tidak ada kebocoran data.

## Prioritas kerja terdekat

1. Review PR #1 dan integrasikan baseline hanya setelah disetujui; verifikasi ketiga commit UI + satu commit dokumentasi.
2. Selesaikan browser QA desktop/mobile.
3. Audit kebutuhan autentikasi dan user isolation.
4. Putuskan hosting + database.
5. Implementasikan dan verifikasi auth/data layer serta migrasi.
6. Siapkan deployment production dan semua release gate.
7. Implementasikan landing page publik.
