# Deployment Runbook — Pundira

Dokumen ini bersifat platform-agnostic. Jangan mengisi langkah spesifik Vercel/VPS sebelum keputusan hosting dibuat.

## 1. Sebelum deployment

- [ ] Hosting dan database telah diputuskan dan dicatat di `DECISIONS.md`.
- [ ] Runtime Node kompatibel dengan versi aplikasi dan dependency.
- [ ] Database production persisten dan dapat diakses dari hosting.
- [ ] Migrations siap dan sudah diuji pada staging.
- [ ] Authentication dan user isolation lulus.
- [ ] AI quota/cost control lulus.
- [ ] Domain dan HTTPS siap.
- [ ] Root route `/` disiapkan sebagai landing page publik dan tidak memuat data privat.
- [ ] Rute `/login` dan `/register` tersedia serta terhubung ke autentikasi yang sudah diuji; jangan publikasikan CTA aktif bila rute belum tersedia.
- [ ] Dashboard dan fitur keuangan memerlukan autentikasi server-side sebelum akses publik dibuka.
- [ ] Metadata landing page ditinjau dan tidak berisi placeholder.
- [ ] Preview produk, bila ada, memakai screenshot UI aktual yang sudah diverifikasi.
- [ ] Tautan Privacy Policy dan Terms menuju halaman aktual dengan isi yang disetujui.
- [ ] Privacy Policy dan Terms tersedia.
- [ ] Backup dan restore diuji.

## 2. Environment variables

Buat daftar variabel berdasarkan source code aktual. Jangan menebak nama variabel. Minimum kategori:
- Database connection/credentials.
- Gemini API key.
- Session/authentication secrets.
- Application environment/base URL.
- AI limits and quota configuration.
- Monitoring/error reporting credentials jika digunakan.

Aturan:
- Set hanya di environment secret platform.
- Jangan commit `.env.local` atau file secret.
- Jangan print nilai secret saat troubleshooting.
- Pisahkan nilai development, staging, dan production.

## 3. Deployment sequence

1. Buat database production dan user dengan least privilege.
2. Ambil backup bila migrasi dari data yang sudah ada.
3. Jalankan migrations sesuai prosedur.
4. Set environment secrets.
5. Deploy aplikasi.
6. Jalankan health check.
7. Jalankan smoke test dengan akun uji.
8. Verifikasi data persistence.
9. Verifikasi log dan monitoring.
10. Buka akses terbatas terlebih dahulu.

## 3.1 Landing page dan public launch

**Status: Planned — belum menjadi langkah deployment sampai fase fondasi keamanan, autentikasi, isolasi data, dan infrastruktur lulus.** Jangan mengarahkan domain production ke landing page yang CTA atau rute privatnya belum siap.

- [ ] Konfirmasi domain production dan HTTPS; nama domain/URL tidak ditetapkan di dokumen ini.
- [ ] Pastikan konfigurasi root route/domain mengirim `/` ke landing page publik yang sudah diuji.
- [ ] Pastikan `/login` dan `/register` adalah rute aktual yang lolos QA sebelum mengaktifkan CTA.
- [ ] Pastikan dashboard dan semua fitur keuangan tetap berada di balik autentikasi dan otorisasi server-side.
- [ ] Verifikasi title, description, canonical/share metadata yang dikonfigurasi, favicon/brand asset, dan tidak ada nilai placeholder.
- [ ] Verifikasi preview hanya menampilkan screenshot produk aktual yang telah disetujui; jika tidak ada, pastikan tidak ada screenshot rekaan.
- [ ] Buka setiap tautan Privacy Policy dan Terms dari landing page; pastikan halaman ada, isi disetujui, dan tidak ada URL placeholder.
- [ ] Jalankan checklist landing page di `QA-TEST-PLAN.md` pada domain staging sebelum publikasi.
- [ ] Periksa kembali root route, CTA, akses guest, dan akses privat setelah deployment serta setelah konfigurasi domain diterapkan.

## 4. Post-deployment verification

- Health endpoint.
- Authentication/session.
- CRUD transaksi.
- Budget aggregation.
- Goal/contribution lifecycle.
- AI request dan limit.
- Error response tidak membocorkan detail.
- Tidak ada API key di browser.
- Database tetap tersedia setelah restart/redeploy.

## 5. Rollback

Sebelum rilis, dokumentasikan:
- Cara kembali ke deployment aplikasi sebelumnya.
- Kompatibilitas schema antara versi lama dan baru.
- Cara menghentikan migration yang gagal.
- Cara restore backup database.
- Siapa yang berwenang melakukan rollback.

Jangan menganggap rollback aplikasi otomatis membatalkan perubahan database.

## 6. Incident response minimum

Jika API key terpapar:
1. Revoke/rotate key segera.
2. Periksa penggunaan dan biaya.
3. Periksa log tanpa menyebarkan secret.
4. Deploy secret baru.
5. Dokumentasikan insiden dan pencegahannya.

Jika ada dugaan akses data lintas pengguna:
1. Batasi/disable endpoint terdampak.
2. Pertahankan bukti log yang relevan dan aman.
3. Identifikasi cakupan data dan pengguna terdampak.
4. Perbaiki authorization dan tambah regression tests.
5. Ikuti kewajiban pemberitahuan yang berlaku.
