# Security & Privacy Requirements — Pundira

Dokumen ini adalah checklist persyaratan, bukan klaim bahwa seluruh kontrol telah diterapkan.

## 1. Release blockers

- [ ] Authentication untuk seluruh fitur privat.
- [ ] Authorization dan ownership check server-side.
- [ ] Tes cross-user/IDOR.
- [ ] Session cookie aman dan lifecycle sesi diuji.
- [ ] Gemini API key hanya berada di server.
- [ ] Rate limit login; AI eksternal wajib dibatasi sebelum diaktifkan.
- [ ] AI eksternal dinonaktifkan untuk data nyata, atau per-user quota dan global AI budget cap serta syarat pemrosesan data lulus.
- [ ] HTTPS dan secret management production.
- [ ] Privacy Policy dan Terms.
- [ ] Backup dan restore teruji.

## 2. Authentication

- Gunakan password hashing yang dirancang untuk password; jangan plaintext atau fast hash biasa.
- Jangan mengungkap apakah email tertentu terdaftar melalui pesan error yang tidak perlu.
- Terapkan rate limiting dan proteksi brute force.
- Session token harus acak dan tidak dapat ditebak.
- Simpan hash token di database jika menggunakan opaque session token.
- Cookie: HttpOnly, Secure pada production HTTPS, SameSite sesuai alur aplikasi, Path yang tepat.
- Logout harus mencabut sesi di server.
- Terapkan expiry dan rotasi sesi sesuai desain.
- Jangan simpan token autentikasi di localStorage kecuali ada alasan dan threat model yang disetujui.

## 3. Authorization dan data isolation

- Ambil user ID dari sesi terverifikasi.
- Jangan percaya `user_id` dari body, query, header yang dikendalikan klien.
- Scope semua query transaksi, anggaran, tujuan, dan kontribusi.
- Untuk update/delete, lakukan ownership check secara atomik bila memungkinkan.
- Jangan mengandalkan menyembunyikan ID atau UI sebagai kontrol keamanan.
- Uji pengguna A mencoba membaca, mengubah, dan menghapus resource pengguna B.
- Uji ID yang tidak ada dan ID milik pengguna lain tanpa membocorkan keberadaan data.
- PostgreSQL: terapkan RLS dan index ownership, gunakan kredensial least-privilege, uji relasi contribution/goal lintas pemilik dan jangan memakai service-role bypass untuk request normal.

## 4. AI endpoint protection

- API key hanya di server dan disimpan sebagai production secret.
- Jangan mengirim API key ke client bundle, response, logs, atau error.
- Terapkan rate limit per IP dan per user.
- Terapkan kuota penggunaan dan global spend cap.
- Terapkan timeout dan batas ukuran request/response.
- Validasi output model sebelum digunakan.
- Jangan izinkan model mengeksekusi operasi finansial.
- Jangan mengirim data yang tidak dibutuhkan ke provider. Jangan mengirim data finansial pribadi/struk nyata ke Gemini unpaid tier. Analisis lokal default; verifikasi syarat penggunaan, privasi dan persetujuan sebelum mengaktifkan provider eksternal.
- Tampilkan penjelasan bahwa hasil AI bersifat informasional dan dapat keliru.
- Siapkan fallback saat provider error/timeout/quota habis.
- Catat penggunaan dan biaya tanpa menyimpan payload keuangan mentah secara default.

## 5. Input, output, dan error

- Validasi semua input di server.
- Batasi ukuran field dan payload.
- Escape/sanitize output sesuai konteks rendering.
- Jangan tampilkan stack trace, SQL, filesystem path, secret, atau detail internal.
- Pastikan pesan error tidak membocorkan data lintas pengguna.
- Gunakan status HTTP yang konsisten dan dokumentasikan perilakunya.

## 6. Data privacy

Sebelum public launch, dokumentasikan:
- Data yang dikumpulkan.
- Tujuan penggunaan tiap kategori data.
- Lama penyimpanan.
- Penyedia pihak ketiga yang menerima data.
- Apakah data keuangan dikirim ke AI eksternal (default tidak untuk data nyata) dan bagaimana persetujuan, kontrol, serta retensi diterapkan.
- Cara pengguna meminta ekspor/penghapusan data.
- Kontak untuk pertanyaan privasi dan dukungan.

Prinsip:
- Data minimization.
- Least privilege.
- No secrets in logs.
- No unnecessary financial payload retention.
- Restrict production database access.

## 7. Operational security

- Pisahkan environment development/test/staging/production.
- Gunakan secret manager atau environment secret milik platform.
- Rotasi secret bila terpapar.
- Patch dependency secara terencana.
- Batasi akses database production.
- Backup terenkripsi bila didukung.
- Uji restore, bukan hanya keberadaan backup.
- Siapkan prosedur insiden dan rollback.

## 8. Security test scenarios

- Anonymous request ke endpoint privat.
- User A membaca resource User B.
- User A mengubah/menghapus resource User B.
- Request tanpa/expired/invalid session.
- Brute-force login.
- AI request berulang hingga limit.
- AI provider timeout dan quota exhaustion.
- Payload terlalu besar atau nominal di luar batas aman.
- Error database tidak membocorkan query/secret.
- API key tidak muncul di source map, browser network response, atau client bundle.

## 9. Smart Capture dan Telegram (pasca-beta)

- OCR gagal/salah tidak boleh langsung mencatat transaksi; user mengecek draft, mengoreksi, lalu menyimpan.
- Jangan menyimpan foto struk permanen secara default; batasi ukuran/jenis file, validasi konten, jangan log foto atau payload struk.
- Link Telegram dari sesi terverifikasi memakai kode berumur pendek dan sekali pakai; simpan hash kode, cek private chat dan ID pengirim, verifikasi secret webhook, cegah replay dan duplikasi; sediakan unlink.
- Validasi ownership dan otorisasi setiap langkah, termasuk konfirmasi dan retry. Token bot hanya di server.
