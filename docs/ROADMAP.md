# Roadmap — Pundira Public Launch

- **Baseline:** 24 Desember 2026
- **Strategi:** selesaikan kesiapan publik, bukan menambah fitur baru.
- **Rule:** fase berikutnya dimulai setelah exit criteria fase sebelumnya terpenuhi.

## Status awal berdasarkan konteks proyek

- [x] Fitur inti transaksi, anggaran, tujuan tabungan, dan analisis AI telah dikembangkan.
- [x] Aturan bisnis kontribusi tabungan dan tanggal Asia/Jakarta telah diterapkan.
- [x] Presisi agregat dan overflow handling telah diperbaiki.
- [x] 48 automated tests terakhir dilaporkan lulus.
- [x] Lint, typecheck, build, dan diff check terakhir dilaporkan lulus.
- [ ] Browser QA desktop/mobile.
- [ ] Git commit/push untuk perubahan terakhir — status perlu dikonfirmasi.
- [ ] Autentikasi dan isolasi data multi-user.
- [ ] Keputusan hosting dan database produksi.
- [ ] AI quota/cost protection.
- [ ] Landing page publik `/` — Planned; dikerjakan setelah fondasi keamanan, autentikasi, isolasi data, dan deployment siap.
- [ ] Deployment production dan soft launch.

## Phase 0 — Dokumentasi dan baseline

**Tujuan:** mengunci kebutuhan, keputusan, dan status proyek.

- [ ] Simpan dokumen ini ke `docs/`.
- [ ] Cocokkan status dokumen dengan kode terbaru.
- [ ] Pastikan semua perubahan lokal sudah commit dan push.
- [ ] Catat versi Node, pnpm, Next.js, dan perintah validasi resmi.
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

- [ ] Pilih pendekatan autentikasi.
- [ ] Rancang tabel user/session dan lifecycle akun.
- [ ] Tambahkan user ownership pada semua data privat.
- [ ] Audit setiap Route Handler untuk autentikasi, otorisasi, dan ownership.
- [ ] Uji IDOR/cross-user access untuk semua endpoint.
- [ ] Uji rate limit login, session expiry, logout, dan invalid session.
- [ ] Pastikan tidak ada endpoint privat yang masih memakai global data scope.

**Exit criteria:** tes negatif lintas pengguna lulus untuk seluruh resource; tidak ada data leak.

## Phase 3 — Keputusan dan persiapan infrastruktur

**Tujuan:** memilih target runtime dan persistence sebelum migrasi.

- [ ] Putuskan hosting.
- [ ] Putuskan database produksi.
- [ ] Verifikasi dukungan runtime Node dan kebutuhan Next.js.
- [ ] Rancang migrasi SQLite ke database produksi bila diperlukan.
- [ ] Pisahkan development, test, staging, production.
- [ ] Rancang backup, restore, connection pooling, dan migration process.

**Exit criteria:** keputusan tercatat di `DECISIONS.md`; proof-of-concept deployment/database berhasil.

## Phase 4 — Implementasi production data layer

**Tujuan:** memastikan data persisten dan aman di production.

- [ ] Implementasikan database produksi dan migrations.
- [ ] Migrasikan repository/data access tanpa mengubah aturan bisnis.
- [ ] Tambahkan user scoping pada seluruh query.
- [ ] Uji transaksi, anggaran, tujuan, kontribusi, periode, dan overflow.
- [ ] Uji backup dan restore.
- [ ] Uji concurrent requests dan transaksi database yang relevan.

**Exit criteria:** seluruh tes integrasi dan acceptance data lulus di staging.

## Phase 5 — AI safety, quota, dan cost control

**Tujuan:** melindungi API key dan biaya saat pengguna publik bertambah.

- [ ] Pastikan key hanya di server.
- [ ] Rate limit per user dan IP.
- [ ] Terapkan kuota per user dan global.
- [ ] Terapkan budget threshold/circuit breaker.
- [ ] Tambahkan timeout, response validation, dan error handling.
- [ ] Logging usage tanpa menyimpan data sensitif yang tidak diperlukan.
- [ ] Uji abuse, request berulang, provider timeout, dan quota exhaustion.

**Exit criteria:** pengujian membuktikan batas penggunaan dan penghentian biaya bekerja.

## Phase 6 — Production readiness

- [ ] Privacy Policy dan Terms.
- [ ] HTTPS, domain, production secrets.
- [ ] Monitoring, error tracking, dan health checks.
- [ ] Backup otomatis dan restore drill.
- [ ] Security review dan dependency review.
- [ ] Smoke test end-to-end di staging.
- [ ] Dokumentasikan rollback dan incident response.

**Exit criteria:** semua acceptance criteria PRD terpenuhi.

## Phase 7 — Landing page publik

**Status: Planned.** Fase ini dimulai setelah Phase 2 autentikasi dan isolasi data, Phase 3 keputusan infrastruktur, Phase 4 data layer production, Phase 5 AI safety, dan Phase 6 production readiness lulus exit criteria. Landing page tidak menggantikan atau mendahului fondasi tersebut.

- [ ] Jadikan `/` landing page publik yang tidak memerlukan login.
- [ ] Tambahkan hero identitas Pundira dengan tagline `Understand your money. Plan your future.`
- [ ] Tambahkan CTA menuju `/register` dan `/login` setelah rute autentikasi benar-benar tersedia.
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

## Prioritas kerja terdekat

1. Verifikasi commit/push dan baseline repository.
2. Selesaikan browser QA desktop/mobile.
3. Audit kebutuhan autentikasi dan user isolation.
4. Putuskan hosting + database.
5. Implementasikan dan verifikasi auth/data layer serta migrasi.
6. Siapkan deployment production dan semua release gate.
7. Implementasikan landing page publik.
