# Pundira — Development Documentation

Dokumentasi ini menjadi panduan kerja untuk membawa Pundira dari kondisi pengembangan lokal menuju aplikasi yang aman dan layak digunakan publik.

## Prinsip penggunaan

1. `PRD.md` adalah sumber kebenaran kebutuhan produk dan batas scope.
2. `ROADMAP.md` mengatur urutan implementasi dan gate penyelesaian.
3. `ARCHITECTURE.md` mencatat arsitektur saat ini dan keputusan arsitektur yang belum final.
4. `SECURITY-PRIVACY.md` berisi persyaratan keamanan, privasi, dan perlindungan biaya AI.
5. `QA-TEST-PLAN.md` menjadi checklist verifikasi sebelum rilis.
6. `DEPLOYMENT-RUNBOOK.md` memandu deployment dan pemeriksaan pascadeploy.
7. `DECISIONS.md` mencatat keputusan penting agar tidak berubah-ubah tanpa alasan.
8. `CHANGELOG.md` mencatat perubahan dokumentasi dan milestone produk.

## Status

Pembaruan 27 Desember 2026 WIB: dokumen asli di main `e156e4f`; branch UI `1333fe1c` (draft PR #1) belum digabung; plan beta menambahkan kandidat Vercel + Supabase, analisis lokal-first, demo terisolasi, dan Smart Capture OCR/Telegram pasca-beta. Ini rencana/keputusan kandidat, bukan status implementasi. Lihat `ROADMAP.md` dan `DECISIONS.md`.

Status awal dokumen ini disusun berdasarkan konteks proyek yang tersedia per 24 Desember 2026. Verifikasi ulang terhadap repository tetap wajib sebelum menganggap setiap item sebagai kondisi terkini.

Gunakan label:
- **Implemented** — sudah ada di kode dan telah diverifikasi.
- **Partially implemented** — sebagian ada, tetapi belum memenuhi kriteria rilis.
- **Planned** — belum dikerjakan.
- **Decision needed** — membutuhkan keputusan eksplisit.
- **Verified** — sudah diuji dengan bukti yang dicatat.

## Landing page dan status akses publik

- **Landing page `/`: Planned.** Root saat ini masih menjadi entry point aplikasi/dashboard; belum ada landing page publik yang terverifikasi.
- **`/login` dan `/register`: Planned.** Autentikasi belum diimplementasikan; CTA publik tidak boleh memberi kesan bahwa registrasi atau login sudah berfungsi.
- **Proteksi dashboard dan fitur keuangan: Planned.** Data privat belum boleh dianggap terlindungi untuk peluncuran multi-user sampai autentikasi dan isolasi data lulus QA.
- **Privacy Policy dan Terms: Planned.** Jangan mengisi tautan, kontak, atau pernyataan kebijakan sebelum konten dan path aktual disetujui.
- Landing page adalah fase tersendiri setelah keamanan, autentikasi, isolasi data, dan kesiapan deployment memenuhi exit criteria roadmap.

Rincian kebutuhan ada di `PRD.md`, urutan fase di `ROADMAP.md`, checklist verifikasi di `QA-TEST-PLAN.md`, dan langkah sebelum publikasi di `DEPLOYMENT-RUNBOOK.md`.

## Aturan kerja

- Jangan menambah fitur di luar kebutuhan public launch tanpa perubahan PRD yang disetujui.
- Jangan mengklaim browser QA, keamanan, atau kesiapan produksi hanya berdasarkan build berhasil.
- Jangan melakukan migrasi database sebelum target hosting dan database diputuskan. Jangan membuka data nyata sebelum auth, RLS, persistence dan cross-user tests lulus.
- Jangan pernah menaruh `GEMINI_API_KEY` di client, repository, log, atau dokumentasi.
- Setiap perubahan harus memiliki tes yang relevan dan hasil validasi yang dicatat.
- Perubahan data keuangan harus menjaga aturan bisnis di PRD.
