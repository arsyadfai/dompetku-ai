# Product Requirements Document (PRD) — Pundira

- **Produk:** Pundira
- **Dokumen:** PRD
- **Versi:** 1.1-draft
- **Tanggal:** 27 Desember 2026 (WIB)
- **Status:** Draft untuk menjadi sumber kebenaran pengembangan
- **Platform awal:** Web responsif
- **Target rilis awal:** beta nonkomersial untuk portofolio dan pengguna terbatas; data nyata hanya setelah release gate terpenuhi.

## 1. Ringkasan produk

Pundira adalah aplikasi pengelolaan keuangan pribadi (personal finance, bukan pembukuan UMKM) berbasis web yang membantu pengguna mencatat transaksi, memahami arus kas, mengelola anggaran, menetapkan tujuan tabungan, dan memperoleh ringkasan analisis berbantuan AI.

Produk ditujukan untuk penggunaan multi-user secara publik. Setiap pengguna harus memiliki akun dan hanya dapat mengakses data miliknya sendiri. AI adalah fitur pendukung pemahaman, bukan penasihat keuangan profesional dan bukan sumber kebenaran untuk angka transaksi.

**Pernyataan nilai:** membantu pengguna memahami kondisi keuangannya dan merencanakan tujuan dengan lebih jelas.

## 2. Tujuan produk

1. Menyediakan pencatatan pemasukan dan pengeluaran yang konsisten.
2. Membantu pengguna memantau anggaran per periode/kategori.
3. Membantu pengguna menetapkan target tabungan dan memantau kontribusinya.
4. Menyajikan ringkasan keuangan berdasarkan data yang dihitung server.
5. Menyediakan analisis AI yang relevan, dibatasi oleh data dan periode laporan yang dipilih.
6. Menyediakan aplikasi yang aman untuk banyak pengguna dan dapat dioperasikan di lingkungan produksi.

## 3. Bukan tujuan (out of scope)

Kecuali diputuskan melalui revisi PRD:
- Integrasi rekening bank, open banking, atau sinkronisasi otomatis.
- Klaim saldo rekening atau kekayaan bersih aktual.
- Transfer antar-rekening atau model double-entry accounting.
- Pembayaran langganan, billing, dan monetisasi berbayar.
- Rekomendasi investasi, trading, pinjaman, atau nasihat keuangan profesional.
- Integrasi AI agent yang dapat melakukan transaksi atau mengubah data keuangan.
- Fitur sosial, komunitas, dan berbagi data keuangan.
- Aplikasi mobile native.

## 4. Pengguna dan akses

### 4.1 Pengguna
- **Guest:** belum login; hanya dapat melihat halaman publik yang memang disediakan.
- **Authenticated user:** dapat mengelola data keuangan miliknya.
- **Operator/admin:** kebutuhan operasional minimum masih perlu diputuskan; jangan membuat panel admin luas tanpa kebutuhan.

### 4.2 Rute publik dan privat
**Planned — belum diimplementasikan**
- `/` menjadi landing page publik dan dapat dibuka tanpa login.
- `/login` dan `/register` menjadi rute autentikasi. `/demo` direncanakan sebagai preview read-only dengan data fiktif; `/dashboard` dan fitur data nyata tetap privat. CTA landing page hanya boleh diarahkan ke rute tersebut setelah halaman dan alur autentikasi tersedia.
- Dashboard dan seluruh fitur keuangan merupakan area privat dan wajib memerlukan sesi terverifikasi.
- Kondisi saat ini belum memiliki autentikasi maupun proteksi rute privat. Jangan menyatakan rute atau fitur tersebut telah aman untuk pengguna publik.
- Domain dan URL deployment belum diputuskan; dokumentasi ini hanya menetapkan path aplikasi.

### 4.3 Persyaratan akun
**Planned.** Provider autentikasi, verifikasi email, dan kebijakan pemulihan akun berstatus **Decision needed**.
- Registrasi dan login menggunakan email serta password, dengan verifikasi dan pemulihan yang diuji sebelum registrasi publik. Google OAuth dapat menjadi opsi beta lebih awal bila konfigurasi dan persetujuan provider tersedia; bukan pengganti diam-diam persyaratan email/password.
- Logout dan pengelolaan sesi.
- Password disimpan dengan password hashing yang aman, bukan plaintext.
- Validasi email dan kebijakan pemulihan akun perlu ditetapkan.
- Proteksi brute force dan penyalahgunaan endpoint autentikasi.
- Cookie sesi harus memiliki konfigurasi keamanan yang sesuai (HttpOnly, Secure pada HTTPS, SameSite yang tepat).
- Setiap endpoint privat memverifikasi identitas dan kepemilikan resource di server.

### 4.4 Isolasi data
**Release blocker**
- Setiap record privat harus terikat pada user ID.
- Query baca, ubah, dan hapus wajib dibatasi berdasarkan user ID dari sesi terverifikasi.
- User ID tidak boleh dipercaya dari request body/query sebagai bukti otorisasi.
- Percobaan akses ID milik pengguna lain harus gagal tanpa membocorkan data.
- Tes lintas pengguna wajib mencakup semua resource utama.

## 5. Ruang lingkup fungsional

### 5.1 Landing page publik
**Planned — belum diimplementasikan**
- Root route `/` menampilkan landing page Pundira, bukan dashboard.
- Hero menampilkan identitas Pundira dan tagline persis: `Understand your money. Plan your future.`
- CTA utama menuju `/register` dan CTA sekunder menuju `/login`; keduanya tetap berstatus Planned sampai autentikasi dan rute tujuan tersedia.
- Bagian fitur menjelaskan pencatatan transaksi, anggaran, target tabungan, dan AI financial insights. Klaim harus sesuai fitur yang telah diverifikasi dan tidak menyiratkan keamanan multi-user yang belum tersedia.
- Preview produk memakai screenshot UI aktual yang disetujui bila tersedia. Jangan membuat atau mengklaim screenshot yang belum diambil dari aplikasi.
- Halaman mencakup cara kerja, FAQ, footer, Privacy Policy, dan Terms. Kebijakan dan tautannya hanya dapat dipublikasikan setelah isi disetujui dan path aktual tersedia; jangan mengarang kontak atau URL.
- Konten dan layout responsif untuk desktop serta mobile.

**Kondisi saat ini:** `/` masih merupakan entry point aplikasi/dashboard. Landing page publik, rute `/login`, `/register`, dan halaman kebijakan belum diverifikasi sebagai implementasi tersedia.

### 5.2 Dashboard
**Implemented — verifikasi ulang sebelum rilis**
- Menampilkan ringkasan pemasukan dan pengeluaran untuk periode yang relevan.
- Menampilkan transaksi terbaru.
- Menampilkan informasi anggaran dan tujuan tabungan bila tersedia.
- Menjelaskan periode dan konteks angka yang ditampilkan.
- Tidak menyebut akumulasi arus kas sebagai saldo rekening.

### 5.3 Transaksi
**Implemented — verifikasi ulang sebelum rilis**
- Membuat, membaca, mengubah, dan menghapus transaksi.
- Mendukung pemasukan dan pengeluaran.
- Memvalidasi nominal, kategori, deskripsi, dan tanggal.
- Tanggal transaksi masa depan ditolak berdasarkan zona waktu Asia/Jakarta.
- Data historis tidak diubah otomatis oleh validasi baru.
- Daftar transaksi tetap dapat dibaca jika agregat tertentu mengalami overflow; agregat yang tidak aman harus ditandai tidak tersedia, bukan ditampilkan sebagai angka perkiraan.

### 5.4 Anggaran
**Implemented — verifikasi ulang sebelum rilis**
- Mengelola anggaran per kategori/periode sesuai implementasi saat ini.
- Penggunaan anggaran dihitung dari transaksi yang memenuhi aturan periode dan kategori.
- Overflow pada satu agregat tidak boleh menghasilkan angka Rupiah yang salah.
- Jika satu kategori tidak dapat dihitung dengan aman, tampilkan status tidak tersedia untuk kategori tersebut dan pertahankan hasil kategori lain yang valid.

### 5.5 Tujuan tabungan
**Implemented — verifikasi ulang sebelum rilis**
- Membuat dan mengelola tujuan tabungan.
- Mencatat kontribusi terhadap tujuan.
- Mengedit kontribusi dengan validasi server.
- Menampilkan progres dan status tujuan.
- Progres boleh lebih dari 100%; progress bar visual dibatasi maksimal 100%, sementara kelebihan nominal tetap ditampilkan.
- Kontribusi setelah tanggal target tetap dihitung sebagai kontribusi; status tujuan mengikuti aturan status di bawah.

### 5.6 Analisis AI
**Partially implemented — hardening required before public release**
- Pengguna memilih periode laporan.
- Server menghitung fakta keuangan dan mengirimkan fakta tersebut sebagai konteks AI.
- Analisis mencakup pemasukan, pengeluaran, anggaran, dan tujuan tabungan yang relevan.
- AI tidak boleh menjadi sumber angka transaksi; angka faktual berasal dari perhitungan server.
- Periode kosong menghasilkan fallback lokal tanpa rekomendasi AI yang tidak berdasar.
- AI harus menjelaskan keterbatasan data dan tidak mengarang fakta.
- API key hanya berada di server.

### 5.7 Smart Capture (Planned — pasca-beta)

- Pengguna login dapat mengunggah foto struk dari web; OCR lokal di browser (kandidat Tesseract.js) membaca merchant, tanggal, total, dan saran kategori.
- Hasil berupa draft yang dapat dikoreksi. Pengguna wajib mengonfirmasi sebelum server menyimpan transaksi; tidak ada pencatatan otomatis dari hasil OCR mentah.
- Validasi server, kepemilikan, tanggal Asia/Jakarta, nominal integer positif, deteksi duplikasi/retry, dan feedback bila OCR gagal. Foto tidak disimpan permanen secara default.
- Tahap berikutnya: satu bot Telegram resmi untuk banyak akun. Hubungkan melalui kode sekali pakai berumur pendek dari akun Pundira yang terautentikasi; pemetaan ID Telegram, webhook terverifikasi, percakapan privat, konfirmasi dan unlink. OCR server perlu pengujian biaya dan waktu eksekusi.
- WhatsApp resmi hanya dievaluasi setelah Telegram stabil; tidak menjanjikan integrasi gratis atau sinkronisasi rekening bank.
- Smart Capture adalah input tambahan bagi transaksi, bukan AI agent yang mengubah data tanpa persetujuan.

## 6. Aturan bisnis wajib

### 6.1 Kontribusi tabungan
- Kontribusi adalah alokasi tabungan yang terpisah.
- Kontribusi bukan pengeluaran dan bukan transfer transaksi.
- Kontribusi tidak mengubah total pemasukan, pengeluaran, atau net cash flow.
- Kontribusi hanya memengaruhi progres tujuan tabungan.

### 6.2 Arus kas
- Aplikasi menggunakan transaksi yang dicatat pengguna.
- Akumulasi arus kas bukan saldo aktual bank/dompet.
- Jangan menyebutnya sebagai account balance atau bank balance.

### 6.3 Periode dan tanggal
- Perhitungan tanggal bisnis menggunakan zona waktu `Asia/Jakarta`.
- Periode laporan harus eksplisit dan konsisten antara UI, server, dan konteks AI.
- Batas awal dan akhir periode harus inklusif sesuai implementasi yang diuji.
- Tanggal transaksi masa depan ditolak.
- Data historis tidak diubah otomatis.

### 6.4 Status tujuan
Urutan evaluasi:
1. Jika total kontribusi >= target, status **Achieved**.
2. Jika belum tercapai dan tanggal target telah lewat, status **Late**.
3. Selain itu, status **In progress**.
Kontribusi setelah tanggal target tetap dihitung. Progres di atas 100% diperbolehkan.

### 6.5 Presisi nominal
- Agregasi nominal harus menjaga integer precision.
- Perhitungan agregat menggunakan BigInt bila diperlukan.
- Nilai yang melebihi batas aman representasi JSON number tidak boleh dibulatkan, dijepit (clamp), atau disajikan sebagai angka palsu.
- Tampilkan status perhitungan tidak tersedia dan pesan yang aman.
- Nominal satu record yang tidak dapat direpresentasikan secara akurat tidak boleh dipaksakan menjadi angka perkiraan.

## 7. Persyaratan nonfungsional

### Keamanan
- Autentikasi dan otorisasi server-side.
- Isolasi data antar pengguna.
- Validasi input di server.
- Rate limiting untuk login dan endpoint AI.
- Secret management melalui environment variables/secret manager.
- Error response tidak membocorkan stack trace, query, secret, atau data pengguna lain.
- HTTPS wajib di produksi.
- Dependency dan konfigurasi deployment ditinjau sebelum rilis.

### Privasi
- Kumpulkan data minimum yang dibutuhkan.
- Jelaskan data yang disimpan dan tujuan pemrosesannya.
- Analisis lokal berbasis angka terverifikasi menjadi default untuk data nyata. Jangan mengirim data finansial pribadi atau foto struk ke Gemini unpaid tier; bila AI eksternal diaktifkan, verifikasi syarat pemrosesan dan biaya, minimalkan data, dan berikan transparansi serta persetujuan yang diperlukan.
- Jangan memasukkan API key atau data keuangan lengkap ke log.
- Sediakan kebijakan retensi dan penghapusan akun/data sebelum public launch.

### Reliabilitas
- Backup database dan prosedur restore harus diuji.
- Ada monitoring error dan kesehatan aplikasi.
- Perubahan schema menggunakan migration yang dapat dilacak.
- Ada prosedur rollback aplikasi dan pemulihan database.

### Usability
- UI responsif untuk desktop dan mobile.
- Loading, empty, error, dan success state jelas.
- Form memiliki validasi dan pesan kesalahan yang dapat dipahami.
- Angka, periode, dan status memiliki label/konteks yang jelas.

## 8. Persyaratan AI dan pengendalian biaya

**Release blocker:** analisis lokal yang akurat harus tersedia. AI eksternal untuk data nyata tetap off sampai kontrol di bawah teruji dan provider memenuhi persyaratan pemrosesan data.
- Gemini API key server-only.
- Rate limit per user dan per IP sesuai risiko.
- Kuota penggunaan per user dan batas global.
- Batas panjang input/output dan timeout.
- Logging penggunaan minimal: user ID internal, waktu, endpoint, status, model, token/usage jika tersedia, estimasi biaya bila dapat dihitung; jangan log isi keuangan mentah secara default.
- Global budget threshold dan circuit breaker untuk menghentikan panggilan ketika batas biaya tercapai.
- Penanganan provider error, timeout, quota exhaustion, dan malformed response.
- Validasi output AI sebelum ditampilkan.
- AI tidak boleh mengubah transaksi, anggaran, atau tujuan.
- Tampilkan bahwa analisis AI bersifat informasional dan dapat keliru.

## 9. Data dan arsitektur

- Aplikasi saat ini menggunakan Next.js App Router, TypeScript, Tailwind, Route Handlers, SQLite melalui `node:sqlite`, dan Gemini REST API.
- SQLite pada filesystem lokal tidak boleh diasumsikan persisten/aman untuk deployment serverless multi-instance.
- **Decision needed:** pilih target hosting dan database produksi sebelum migrasi.
- PostgreSQL managed merupakan kandidat yang perlu dievaluasi untuk hosting publik/serverless, tetapi belum diputuskan.
- Semua operasi data privat harus memakai user scope setelah autentikasi diterapkan.
- Migration, backup, restore, dan environment separation wajib tersedia.

## 10. Privasi, legal, dan kepercayaan

Sebelum membuka registrasi publik:
- Privacy Policy.
- Terms of Service.
- Penjelasan penggunaan AI dan pihak pemroses data.
- Kontak dukungan/kanal pelaporan masalah.
- Prosedur penghapusan akun dan data.
- Pernyataan bahwa Pundira bukan penasihat keuangan profesional.
- Evaluasi kewajiban hukum yang berlaku di wilayah operasi.

## 11. Acceptance criteria public launch

Public launch tidak boleh dilakukan sebelum seluruh poin kritis berikut lulus:
1. Browser QA desktop dan mobile selesai.
2. Registrasi, login, logout, sesi, dan pemulihan akun sesuai keputusan produk telah diuji.
3. Tes isolasi data membuktikan pengguna A tidak dapat membaca/mengubah/menghapus data pengguna B.
4. Database produksi persisten, backup, dan restore telah diuji.
5. Gemini key tidak terekspos di browser atau repository.
6. AI eksternal untuk data nyata dinonaktifkan, atau rate limit, kuota, budget cap, circuit breaker dan persyaratan pemrosesan data terbukti; fallback lokal bekerja.
7. Privacy Policy dan Terms tersedia.
8. HTTPS, secret production, monitoring, dan error handling siap.
9. Smoke test produksi untuk transaksi, anggaran, tujuan, kontribusi, serta analisis lokal/AI yang diizinkan lulus.
10. Tidak ada known critical/high security issue yang belum dimitigasi.
11. Rollback dan incident response dasar terdokumentasi.
12. Landing page `/` dapat diakses tanpa login, sedangkan dashboard dan fitur keuangan menolak guest setelah autentikasi diterapkan.
13. CTA mengarah ke rute autentikasi yang berfungsi; tidak ada CTA yang menyiratkan registrasi/login tersedia sebelum implementasinya diverifikasi.
14. Screenshot preview, metadata, FAQ, footer, Privacy Policy, dan Terms sesuai konten aktual serta tautannya lulus pemeriksaan.
15. Landing page lulus QA responsive desktop/mobile dan navigasi keyboard dasar.

## 12. Metrik awal

Jangan membuat target angka sebelum baseline tersedia. Pantau:
- Pengguna terdaftar dan pengguna aktif.
- Keberhasilan login.
- Keberhasilan operasi transaksi/anggaran/tujuan.
- Tingkat error aplikasi.
- Jumlah dan biaya panggilan AI.
- Latensi endpoint utama.
- Jumlah laporan masalah pengguna.

## 13. Open decisions

- Hosting target: Vercel atau VPS/alternatif.
- Database produksi: managed PostgreSQL atau opsi lain yang sesuai.
- Provider autentikasi: implementasi sendiri atau layanan terkelola.
- Verifikasi email dan pemulihan password.
- Kebijakan kuota AI per user dan batas global.
- Kebijakan retensi dan penghapusan data.
- Kanal dukungan dan prosedur admin minimum.
- Domain dan nama/legal brand final.
