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
- **Pilihan kandidat:** Vercel, VPS, atau platform lain.
- **Kriteria:** kompatibilitas Next.js/Node, persistence, biaya, operasional, monitoring, dan kemudahan deployment.
- **Belum diputuskan.**

### DEC-007 — Database production
- **Status:** Decision needed
- **Pilihan kandidat:** managed PostgreSQL atau database lain yang terbukti cocok dengan hosting.
- **Kriteria:** persistence, concurrency, backup/restore, migration, connection pooling, biaya.
- **Belum diputuskan.**

### DEC-008 — Authentication provider/implementation
- **Status:** Decision needed
- **Kriteria:** keamanan sesi, integrasi Next.js, ownership enforcement, biaya, kemudahan pemeliharaan.
- **Persyaratan minimum:** email/password sesuai rencana produk, logout, expiry, proteksi brute force, dan isolasi data.

### DEC-009 — Email verification dan password recovery
- **Status:** Decision needed
- **Kriteria:** risiko akun, provider email, biaya, dan UX.
- **Jangan mengklaim tersedia sebelum implementasi dan tes.**

### DEC-010 — AI usage limits
- **Status:** Decision needed
- **Kriteria:** batas biaya yang sanggup ditanggung, pola penggunaan, provider quota, dan pengalaman pengguna.
- **Persyaratan:** per-user rate/usage limit, global budget cap, circuit breaker.

### DEC-011 — Data retention and account deletion
- **Status:** Decision needed
- **Persyaratan:** kebijakan retensi, penghapusan akun, backup retention, dan pemrosesan data oleh provider AI harus terdokumentasi.

## Template keputusan baru

### DEC-XXX — [Judul]
- **Tanggal:**
- **Status:** Proposed / Accepted / Superseded
- **Konteks:**
- **Pilihan yang dipertimbangkan:**
- **Keputusan:**
- **Alasan:**
- **Konsekuensi:**
