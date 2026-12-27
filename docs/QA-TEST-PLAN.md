# QA & Release Test Plan — Pundira

## 1. Aturan bukti

Setiap hasil harus mencatat:
- Tanggal dan environment.
- Commit SHA.
- Browser/OS/device bila browser QA.
- Langkah reproduksi.
- Expected result dan actual result.
- Status Pass/Fail/Blocked.
- Screenshot/log yang tidak mengandung secret atau data pribadi.

Build/test lulus bukan bukti browser QA lulus.

Baseline 27 Desember 2026 WIB: UI branch `1333fe1c` dilaporkan 59/59 tests lulus, typecheck, lint file yang berubah dan production build lulus; smoke demo mobile 375px dark/light, pagination transaksi/ledger dan filter bulan telah diverifikasi. Ini tidak menutup seluruh browser checklist desktop/mobile CRUD, aksesibilitas, atau auth. Ulangi pada baseline gabungan dengan database uji, tanpa data pribadi.

### QA final Checkpoint C — PASS

27 Desember 2026 WIB · `feat/auth-data-foundation` · `cf051e39799bf6a654f080e03829750b1108c919`

Windows, Edge 159 headless desktop dengan profil baru. Build produksi lokal di `http://localhost:3000`, mode privat, Supabase `pundira-staging`, SMTP Brevo dan kotak masuk Gmail nyata. Satu alias baru, nol akun sebelum pengujian. Kedua tautan dibuka langsung dari href email di profil yang sama tanpa menyusun ulang URL.

| Langkah | Hasil yang diharapkan | Bukti browser dan server | Status |
| --- | --- | --- | --- |
| Buka dashboard tanpa sesi, daftar lewat UI | Masuk ke login, lalu tampil instruksi verifikasi | `/` → `/login` → “Periksa emailmu.” Akun belum terkonfirmasi dan belum pernah login | PASS |
| Buka tautan verifikasi, lanjut ke dashboard | Callback menerima token dan membuat sesi privat | Brevo 302 → `/auth/confirm` dengan `type=email` dan token hash → 307 ke `/login?verified=1`. Tampil “Email terverifikasi.” Dashboard kosong, `GET /api/transactions` 200 | PASS |
| Keluar lalu pilih Lupa kata sandi | Sesi berakhir dan email pemulihan diterima | “Kamu sudah keluar.” API transaksi 401. Form pemulihan menampilkan “Periksa emailmu.” Email kedua diterima | PASS |
| Buka tautan pemulihan | Callback menerima token dan memasang marker HMAC | Brevo 302 → `/auth/confirm` dengan `type=recovery` dan token hash → 307 ke `/reset-password`. Cookie marker HttpOnly, Secure, path `/reset-password` | PASS |
| Isi dan konfirmasi sandi baru, kirim lewat UI | Server memvalidasi dan mengonsumsi marker, memperbarui sandi, menutup sesi | Tombol aktif setelah input valid. “Kata sandi diperbarui.” Cookie marker dan sesi hilang, API transaksi 401 | PASS |
| Login dengan sandi baru lalu keluar | Akses privat pulih hanya selama sesi aktif | Dashboard privat dan API transaksi 200. Setelah logout akhir, API 401 dan cookie kosong | PASS |

Pembersihan staging terverifikasi. Satu akun uji dihapus berdasarkan ID dan alias yang cocok. Hitungan akhir untuk akun tersebut menunjukkan 0 pengguna, 0 sesi, dan 0 catatan konsumsi marker. Tidak ada data finansial yang dibuat. Cakupan hanya alur C di atas. Verifikasi SMTP dan kebijakan sandi provider yang dilaporkan sebelumnya tidak diulang sebagai pengujian konfigurasi.

## 2. Automated checks

Jalankan dari root repository sesuai scripts yang tersedia:

```bash
pnpm test
pnpm lint
pnpm typecheck
pnpm build
git diff --check
```

Catat jika nama script berbeda atau ada perintah yang belum tersedia. Pastikan database uji terisolasi dan tidak memakai data produksi.

## 3. Browser QA — desktop

- [ ] Dashboard tampil dan angka memiliki label periode.
- [ ] Buat transaksi pemasukan.
- [ ] Buat transaksi pengeluaran.
- [ ] Edit transaksi.
- [ ] Hapus transaksi dengan konfirmasi yang jelas.
- [ ] Validasi nominal dan tanggal.
- [ ] Tanggal masa depan ditolak.
- [ ] Anggaran tampil dan penggunaan dihitung benar.
- [ ] Buat tujuan tabungan.
- [ ] Tambah kontribusi.
- [ ] Edit kontribusi.
- [ ] Progres 100% dan di atas 100% tampil benar.
- [ ] Status late/achieved/in progress benar.
- [ ] Analisis AI menggunakan periode yang dipilih.
- [ ] Periode kosong menampilkan fallback yang benar.
- [ ] Loading, empty, error, success state tampil benar.
- [ ] Refresh tidak merusak data atau state penting.

## 4. Browser QA — mobile

Ulangi alur utama pada viewport mobile:
- [ ] Navigasi dapat digunakan.
- [ ] Tidak ada horizontal overflow.
- [ ] Form dan keyboard tidak menutupi tombol penting.
- [ ] Dialog/modal muat di layar.
- [ ] Angka Rupiah tidak terpotong.
- [ ] Daftar transaksi mudah dibaca.
- [ ] Grafik/visual tidak meluber.
- [ ] Tap target memadai.

## 4.1 Landing page publik dan batas akses

**Status: Planned — belum dapat diverifikasi sebelum landing page, autentikasi, dan proteksi rute diimplementasikan.** Jangan menandai Pass berdasarkan build atau render statis saja.

- [ ] Guest dapat membuka `/` tanpa login dan melihat landing page, bukan dashboard atau data keuangan.
- [ ] CTA registrasi menuju `/register` dan CTA login menuju `/login` setelah rute tersebut tersedia; navigasi tujuan dan state gagal diuji.
- [ ] `/login` dan `/register` hanya mengakses alur autentikasi yang benar-benar diimplementasikan.
- [ ] Guest yang membuka dashboard atau fitur keuangan ditolak/diarahkan sesuai keputusan autentikasi; pengguna login dapat masuk ke area privat.
- [ ] Uji responsive sekurangnya pada viewport 320, 390, 768, 1280, dan 1440 px; catat overflow horizontal, pemotongan teks, dan CTA yang tertutup.
- [ ] Periksa hierarki hero, section fitur, cara kerja, FAQ, preview, footer, dan tap target desktop/mobile.
- [ ] Jika preview produk ditampilkan, bandingkan dengan screenshot UI aktual dari build yang diuji; jangan memakai mockup yang diklaim sebagai screenshot aktual.
- [ ] Periksa metadata dasar pada HTML: title, description, dan metadata share yang memang dikonfigurasi. Catat nilai aktual dan pastikan tidak berisi placeholder.
- [ ] Privacy Policy dan Terms memiliki isi yang telah disetujui, tautan menuju path aktual, dapat dibuka, dan tidak mengarah ke halaman kosong atau placeholder.
- [ ] Periksa navigasi keyboard untuk CTA, FAQ, dan tautan footer; fokus terlihat dan urutannya masuk akal.
- [ ] Simpan screenshot desktop/mobile dan hasil tautan tanpa data pribadi atau secret.

## 5. Business rule regression

- [ ] Kontribusi tabungan tidak menambah expense.
- [ ] Kontribusi tabungan tidak mengubah income.
- [ ] Kontribusi tabungan tidak mengubah net cash flow.
- [ ] Akumulasi cash flow tidak diberi label saldo rekening.
- [ ] Periode menggunakan Asia/Jakarta.
- [ ] Batas awal/akhir periode konsisten.
- [ ] Historical rows tidak berubah otomatis.
- [ ] Progres goal boleh lebih dari 100%.
- [ ] Progress bar dibatasi 100%, excess tetap terlihat.
- [ ] Goal achieved jika kontribusi >= target.
- [ ] Goal late jika belum tercapai dan tanggal target lewat.
- [ ] Kontribusi setelah deadline tetap dihitung.
- [ ] Overflow tidak dibulatkan atau di-clamp menjadi angka palsu.

## 6. Multi-user security tests

Setelah auth diterapkan:
- [ ] Anonymous tidak dapat mengakses API privat.
- [ ] User A hanya melihat data A.
- [ ] User B hanya melihat data B.
- [ ] A tidak dapat membaca ID transaksi B.
- [ ] A tidak dapat mengubah/menghapus transaksi B.
- [ ] A tidak dapat membaca/mengubah/menghapus goal, contribution, atau budget B; A tidak dapat membuat contribution pada goal B.
- [ ] A tidak dapat melihat agregat/report/analis B; uji query langsung melalui kebijakan RLS.
- [ ] Demo selalu data fiktif dan semua metode mutasi ditolak; mode nyata tanpa konfigurasi valid gagal tertutup.
- [ ] Mengubah `user_id` di request tidak memberi akses.
- [ ] Logout mencabut sesi.
- [ ] Expired/invalid session ditolak.

## 7. AI tests

- [ ] API key tidak ada di client.
- [ ] Server menghitung angka faktual.
- [ ] AI tidak mengarang angka yang bertentangan dengan evidence.
- [ ] Periode yang dipilih konsisten.
- [ ] Periode kosong tidak menghasilkan rekomendasi tanpa dasar.
- [ ] Timeout/provider error ditangani.
- [ ] Rate limit per user/IP bekerja.
- [ ] Kuota per user bekerja.
- [ ] Global budget cap/circuit breaker bekerja.
- [ ] Output malformed ditolak atau fallback.
- [ ] Log tidak menyimpan API key atau payload sensitif berlebihan.

## 8. Production smoke tests

Setelah deploy ke staging/production:
- [ ] HTTPS aktif.
- [ ] Health check berhasil.
- [ ] Login/logout berhasil.
- [ ] CRUD transaksi berhasil.
- [ ] Budget read/calculation benar.
- [ ] Goal dan contribution berhasil.
- [ ] Analisis lokal berhasil; bila AI eksternal untuk data nyata diaktifkan, uji provider yang diizinkan dalam kuota.
- [ ] Database tetap persisten setelah redeploy/restart.
- [ ] Backup tersedia dan restore pernah diuji.
- [ ] Monitoring menerima error test yang aman.
- [ ] Rollback procedure dapat dijalankan.

## 9. Release decision

**No-go** jika ada:
- Cross-user data access.
- Secret/API key exposure.
- Data loss atau perhitungan keuangan yang salah.
- Database tidak persisten.
- AI eksternal aktif tanpa kontrol biaya/privasi; atau fallback lokal tidak berfungsi.
- Critical/high security issue tanpa mitigasi.
- Backup/restore tidak tersedia.

## 10. Smart Capture regression (pasca-beta)

- [ ] Foto buram / hasil OCR kosong / total ambigu / tanggal invalid tidak menghasilkan transaksi otomatis.
- [ ] Koreksi draft, cancel dan confirm diuji; perubahan hanya setelah confirm dan ownership benar.
- [ ] Retry webhook/submit dan struk ganda tidak menghasilkan pencatatan duplikat tanpa konfirmasi baru.
- [ ] Kode Telegram kedaluwarsa/terpakai, webhook secret salah, chat grup, akun tidak tertaut, unlink, dan konfirmasi lintas user ditolak.
- [ ] Tidak ada foto struk atau token bot di log, client bundle ataupun data demo.
