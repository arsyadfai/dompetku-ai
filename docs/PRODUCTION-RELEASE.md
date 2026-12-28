
# Checklist rilis akun nyata (internal)
 
Definisi rilis: Pundira, aplikasi personal nonkomersial. Tidak memakai label beta di UI.
Demo portfolio terpisah dengan data fiktif dan mutasi ditolak. Domain opsional
bisa dihubungkan kemudian; tidak ada pembelian domain atau paket berbayar otomatis.
 
## Isolasi deployment
- Vercel project demo tetap `PUNDIRA_DEMO_ONLY=true`, tanpa Supabase atau secret.
- Vercel project akun nyata: production deployment saja, project Supabase production
  baru dan kosong, tidak memakai staging atau data SQLite. Preview forced-demo.
- Private mode mengharuskan seluruh konfigurasi di bawah, jika kurang/tidak cocok
  server tetap demo (fail closed). Tidak boleh membuka produksi dengan SQLite.
- Jangan menyalin `.env.local`, credential staging, Gemini key, atau data pengguna.
 
| Variable private production | Nilai / aturan |
| --- | --- |
| PUNDIRA_HOSTED_PRIVATE_MODE | true |
| PUNDIRA_DEMO_ONLY | false |
| PUNDIRA_PRIVATE_DATA_MODE | true |
| PUNDIRA_PRODUCTION_SUPABASE_REF | Ref project production yang diverifikasi |
| NEXT_PUBLIC_SUPABASE_URL | HTTPS URL Supabase production yang sama persis dengan ref |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Publishable key production, bukan service role |
| PUNDIRA_SITE_URL | Origin HTTPS kanonis, tanpa path, query, atau fragment |
| PUNDIRA_RECOVERY_MARKER_SECRET | Secret acak baru 32 byte dalam hex, simpan di server saja |
 
Vercel `VERCEL=1` dan `VERCEL_ENV=production` harus disediakan platform.
 
## Sebelum akses publik
- [x] Build UI final demo dan tes lokal branch wallet (111 pass, 2 integration skip).
- [x] Production Supabase terpisah Rp0, migration empat file diterapkan.
- [x] RLS aktif pada seluruh tabel aplikasi; SQL rollback fixture wallet 20/20;
  transaksi, budget, target, kontribusi, anon, sesi invalid dan replay recovery lulus.
- [ ] Verifikasi kembali semua policy/privilege, anonymous API, dan auth A/B HTTP
  pada production dengan akun uji yang disetujui; bersihkan fixture.
- [ ] Buat Vercel project terpisah, siapkan origin HTTPS; jangan sambungkan otomatis
  secret Git/hosting atau expose data pribadi. Build dari snapshot commit yang disetujui.
- [ ] Konfigurasi SMTP production, verifikasi email, reset sandi dan OAuth Google
  dengan redirect tepat, tanpa wildcard production. Uji melalui layanan email sesungguhnya.
- [ ] Terapkan pembatasan pendaftaran/permintaan auth sesuai kuota, review CAPTCHA
  jika dibutuhkan, uji rotasi recovery secret serta prosedur rollback.
- [ ] Privacy Policy/Terms disetujui (jelaskan penyimpanan dan penghapusan data,
  analisis lokal dan hanya saran umum AI, risiko serta batas layanan).
- [ ] Periksa security advisor; INFO tabel recovery sengaja tidak memiliki policy
  langsung. RPC SECURITY DEFINER hanya authenticated, validasi user/session,
  HMAC server dan konsumsi sekali; uji ulang sebelum membuka pendaftaran.
- [x] Origin mutasi API hosted harus sama persis dengan origin HTTPS aplikasi.
- [x] Gemini hosted hanya memakai pustaka saran umum yang sudah dibuat; tidak
  ada panggilan eksternal dari akun maupun secret/key AI di produksi.
- [ ] Uji akses akun setelah sign out, akses silang antar pengguna, header no-store,
  secret key dan HMAC tidak berada di browser bundle, backup/restore dan monitoring.
- [ ] Launch setelah semua gate lulus. Promo memakai akun fiktif dan menyebut
  fungsi yang telah tersedia; tidak mengklaim aplikasi terhubung bank atau bebas risiko.

## Domain dan SEO
- Canonical production: https://pundira.arcapada.my.id (DNS pending).
- Demo terpisah: https://demo-pundira.arcapada.my.id (DNS pending); domain utama arcapada.my.id tidak diubah.
- Default noindex untuk semua halaman. Hanya landing production valid bisa index setelah PUNDIRA_PUBLIC_INDEXING=true; sitemap hanya mencantumkan landing. Demo, preview, login, dashboard, auth dan API bukan halaman SEO.
- Setelah launch sah, verifikasi Google Search Console menggunakan DNS pemilik domain, ajukan sitemap, dan cek canonical.