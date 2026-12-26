# Architecture & Product Decision Log — Pundira

Catat keputusan dengan format:
- **ID**
- **Tanggal**
- **Status:** Proposed / Accepted / Superseded
- **Konteks**
- **Keputusan**
- **Konsekuensi**

## Keputusan yang sudah menjadi aturan produk

### DEC-001 — Kontribusi tabungan terpisah dari transaksi
- **Status:** Accepted
- **Keputusan:** kontribusi adalah alokasi/progres tabungan, bukan expense atau transfer.
- **Konsekuensi:** tidak mengubah income, expense, dan net cash flow.

### DEC-002 — Tidak mengklaim saldo rekening
- **Status:** Accepted
- **Keputusan:** data transaksi hanya merepresentasikan transaksi yang dicatat pengguna.
- **Konsekuensi:** label akumulasi cash flow tidak boleh disebut saldo aktual bank/dompet.

### DEC-003 — Server adalah sumber angka faktual
- **Status:** Accepted
- **Keputusan:** server menghitung fakta keuangan; AI menginterpretasikan evidence tersebut.
- **Konsekuensi:** AI tidak boleh menjadi sumber angka utama.

### DEC-004 — Zona waktu bisnis
- **Status:** Accepted
- **Keputusan:** gunakan `Asia/Jakarta` untuk tanggal dan status berbasis kalender.
- **Konsekuensi:** batas periode dan tanggal masa depan harus konsisten.

### DEC-005 — Presisi nominal
- **Status:** Accepted
- **Keputusan:** jangan membulatkan/clamp nilai agregat yang melampaui batas aman.
- **Konsekuensi:** tandai perhitungan tidak tersedia jika tidak dapat direpresentasikan secara aman.

## Keputusan yang masih terbuka

### DEC-006 — Hosting production
- **Status:** Decision needed
- **Kandidat utama untuk PoC:** Vercel Hobby bagi beta nonkomersial; untuk penggunaan komersial, pilih plan yang mengizinkan atau platform lain.
- **Kriteria:** kompatibilitas Next.js/Node, persistence, biaya, operasional, monitoring, dan kemudahan deployment.
- **Belum diputuskan.**

### DEC-007 — Database production
- **Status:** Accepted (27 Desember 2026 WIB; Supabase PostgreSQL dipilih, PoC pending)
- **Kandidat utama untuk PoC:** Supabase managed PostgreSQL (terintegrasi Auth); verifikasi persistence, pooling dan restore.
- **Kriteria:** persistence, concurrency, backup/restore, migration, connection pooling, biaya.
- **Keputusan:** Supabase PostgreSQL; migrasi hanya setelah PoC persistence, RLS, pooling/restore.

### DEC-008 — Authentication provider/implementation
- **Status:** Accepted (27 Desember 2026 WIB; Supabase Auth dipilih, PoC pending)
- **Kriteria:** keamanan sesi, integrasi Next.js, ownership enforcement, biaya, kemudahan pemeliharaan.
- **Keputusan:** Supabase Auth; tidak menggunakan Better Auth/Clerk. Email/password sesuai PRD, logout, expiry, proteksi brute force, dan isolasi data; Google OAuth opsional untuk pilot.

### DEC-009 — Email verification dan password recovery
- **Status:** Decision needed
- **Kriteria:** risiko akun, provider email, biaya, dan UX.
- Supabase SMTP bawaan tidak cocok untuk pendaftaran umum; siapkan custom SMTP/domain bila dibutuhkan, atau batasi pilot ke Google OAuth dengan persetujuan eksplisit. Jangan mengklaim recovery berhasil sebelum diuji.

### DEC-010 — AI usage limits
- **Status:** Decision needed
- **Kriteria:** batas biaya yang sanggup ditanggung, pola penggunaan, provider quota, dan pengalaman pengguna.
- **Persyaratan:** per-user rate/usage limit, global budget cap, circuit breaker.

### DEC-011 — Data retention and account deletion
- **Status:** Decision needed
- **Persyaratan:** kebijakan retensi, penghapusan akun, backup retention, dan pemrosesan data oleh provider AI harus terdokumentasi.

### DEC-012 — Demo dan data nyata dipisahkan
- **Status:** Proposed (27 Desember 2026 WIB)
- **Keputusan:** pertahankan demo read-only data fiktif. Area nyata hanya aktif setelah auth, ownership dan persistence lulus. Default fail-closed, jangan mengganti guard Vercel yang ada sebelum itu.
- **Konsekuensi:** portfolio bisa didemokan tanpa membahayakan data nyata.

### DEC-013 — Analisis finansial lokal sebagai default
- **Status:** Proposed
- **Keputusan:** Gemini unpaid tidak menerima data pribadi finansial; AI eksternal nonaktif untuk data nyata sampai syarat pemrosesan, transparansi dan kontrol biaya tervalidasi. Fallback lokal tetap berguna.

### DEC-014 — Smart Capture dan bot Telegram setelah beta
- **Status:** Proposed
- **Keputusan:** OCR web terlebih dahulu, draft + konfirmasi, tanpa retensi foto default. Telegram webhook dengan akun tertaut dan konfirmasi. WhatsApp resmi kemudian, bila biaya dan kebutuhan layak.
- **Konsekuensi:** tidak menambah risiko sebelum fondasi multi-user lulus.

## Template keputusan baru

### DEC-XXX — [Judul]
- **Tanggal:**
- **Status:** Proposed / Accepted / Superseded
- **Konteks:**
- **Pilihan yang dipertimbangkan:**
- **Keputusan:**
- **Alasan:**
- **Konsekuensi:**
