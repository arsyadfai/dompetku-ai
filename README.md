<p align="center">
  <img src="public/brand/pundira-wordmark.png" alt="Pundira" width="260" />
</p>

# Pundira

**Personal Finance Dashboard & AI-assisted Financial Analysis**  
Aplikasi keuangan pribadi berbahasa Indonesia dengan pencatatan transaksi, anggaran bulanan, target tabungan, laporan, dan analisis berbantuan Gemini.

> **Status:** Dalam pengembangan · fitur inti tersedia di source code; demo publik belum disiapkan. Dirancang sebagai aplikasi lokal untuk satu pengguna.

## Tentang proyek

Pundira dibuat untuk membantu pengguna memahami arus kas, mengendalikan pengeluaran, dan memantau tujuan menabung dari satu antarmuka. Fokus pengembangannya adalah data keuangan yang konsisten, perhitungan rupiah yang presisi, serta laporan AI berbasis data yang dapat ditelusuri.

## Fitur

| Modul | Kemampuan |
| --- | --- |
| Ikhtisar | Ringkasan pemasukan, pengeluaran, arus kas, dan perencanaan keuangan |
| Transaksi | Tambah, edit, hapus, pencarian, filter, kategori, dan tanggal transaksi |
| Anggaran | Anggaran per kategori dan bulan, dengan realisasi berdasarkan pengeluaran |
| Target tabungan | Target nominal dan tanggal, pencatatan kontribusi, progres, dan status target |
| Buku besar | Daftar dan riwayat transaksi |
| Laporan | Perbandingan periode dan ringkasan keuangan dari data transaksi |
| Analis keuangan | Analisis berbantuan Gemini dengan keluaran terstruktur dan fallback ringkasan lokal |

Kontribusi tabungan dicatat terpisah dari pengeluaran konsumsi, sehingga tidak mengubah arus kas bersih transaksi.

## Tech stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Motion.
- **Backend:** Next.js Route Handlers, Node.js.
- **Database:** SQLite melalui modul bawaan `node:sqlite`.
- **AI:** Google Gemini API melalui request server-side.
- **Testing & tooling:** Node.js test runner, ESLint, TypeScript, pnpm.

## Engineering highlights

- Nominal rupiah disimpan sebagai bilangan bulat; agregasi menggunakan pemeriksaan presisi dan batas angka aman JavaScript.
- Validasi data pada API, constraint database, dan query SQLite berparameter.
- Periode transaksi dan laporan mengikuti zona waktu Asia/Jakarta.
- Analisis Gemini menerima ringkasan keuangan periode terpilih dan snapshot target tabungan, bukan daftar deskripsi transaksi mentah. Temuan dan rekomendasi diminta merujuk pada ID bukti yang tersedia, kemudian respons divalidasi oleh aplikasi.
- UI menyediakan ringkasan lokal saat analisis AI tidak tersedia. API key tetap di server.
- Test mencakup validasi transaksi, perhitungan anggaran, periode laporan, presisi nominal, target tabungan, dan analisis keuangan.

## Arsitektur

```text
React UI (Next.js App Router)
        │
        ▼
Route Handlers (/api/*)
        ├── Validation & financial logic
        │        └── SQLite persistence
        └── Financial analysis context
                 └── Gemini API (optional)
```

```text
dompetku-ai/
├── src/
│   ├── app/
│   │   ├── page.tsx               # navigasi, dashboard, transaksi, laporan
│   │   ├── planning.tsx           # anggaran dan target tabungan
│   │   ├── api/                   # route handlers
│   │   └── globals.css            # gaya antarmuka
│   └── lib/                       # database, validasi, logika keuangan, test
├── public/brand/                  # aset resmi Pundira
├── docs/                          # keputusan desain
├── package.json
└── README.md
```

## Menjalankan secara lokal

### Prasyarat

- Git.
- Node.js dengan dukungan `node:sqlite` dan TypeScript type stripping (disarankan Node.js 22.13+ atau 24 LTS).
- pnpm sesuai `packageManager` di [package.json](package.json) (10.27.0).

```sh
git clone https://github.com/arsyadfai/dompetku-ai.git
cd dompetku-ai
pnpm install --frozen-lockfile
pnpm dev
```

Buka [http://localhost:3000](http://localhost:3000). Database lokal `data/dompetku.sqlite` dan tabel yang diperlukan dibuat otomatis oleh aplikasi. Tidak perlu menjalankan server database terpisah.

### Konfigurasi AI (opsional)

Untuk menggunakan analisis Gemini, buat file `.env.local` di root proyek:

```dotenv
GEMINI_API_KEY=your_gemini_api_key
```

Ganti placeholder dengan API key milik sendiri, lalu restart development server bila diperlukan. Jangan commit atau membagikan API key. Fitur pencatatan dan laporan lokal tetap dapat digunakan tanpa Gemini.

## API

| Endpoint | Method | Fungsi |
| --- | --- | --- |
| `/api/transactions` | GET, POST, PUT, DELETE | Data transaksi |
| `/api/budgets` | GET, POST, PUT, DELETE | Anggaran bulanan |
| `/api/goals` | GET, POST, PUT, DELETE | Target tabungan |
| `/api/goals/contributions` | POST, PUT, DELETE | Kontribusi tabungan |
| `/api/analyze` | POST | Laporan keuangan berdasarkan periode |

## Validasi dan build

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Untuk menjalankan hasil build secara lokal, gunakan `pnpm start`. Script dalam package.json menyiapkan flag Node.js yang dibutuhkan SQLite dan test. Hasil pengujian dan build perlu diverifikasi pada lingkungan deployment yang dipilih.

## Deployment & batasan saat ini

Pundira menggunakan file SQLite lokal yang perlu penyimpanan persisten dan dapat ditulis. Hosting dengan filesystem sementara atau read-only tidak cocok untuk menyimpan transaksi secara persisten tanpa perubahan strategi penyimpanan.

Saat ini aplikasi belum memiliki autentikasi multi-user atau isolasi akun. Jangan membuka instance yang menyimpan data keuangan asli ke internet. Untuk demo publik, gunakan data dummy dan pertimbangkan kontrol akses, batas penggunaan AI, serta penyimpanan yang sesuai sebelum deployment.

Analisis AI bersifat informatif, bukan nasihat finansial profesional.

## Roadmap

- [x] Transaksi, anggaran, kontribusi, dan target tabungan.
- [x] Dashboard dan laporan multi-periode.
- [x] Integrasi analisis Gemini dan fallback lokal.
- [x] Test untuk logika inti keuangan.
- [ ] Dokumentasi screenshot dan demo dengan data dummy.
- [ ] Review end-to-end, kontrol akses dan strategi penyimpanan untuk deployment.
- [ ] CI/CD dan demo publik.

## Dokumentasi dan aset

- [Audit dan keputusan desain UI/UX](docs/ui-ux-redesign-audit.md).
- [Aset brand](public/brand/): `pundira-symbol.png` dan `pundira-wordmark.png`.

**Arrisyad Faizon** · [GitHub](https://github.com/arsyadfai)

### Demo publik untuk portofolio

Mode demo-only menampilkan transaksi fiktif untuk enam bulan terakhir,
anggaran, target tabungan, dan ringkasan lokal berdasarkan periode yang dipilih.
Pengunjung dapat mengeksplorasi dashboard, mencari/memfilter transaksi, melihat
buku besar, laporan, dan Analis Keuangan. Semua operasi perubahan data ditolak
oleh server; UI juga menandai kontrol tersebut sebagai nonaktif.

Jalankan demo di Windows PowerShell:

```powershell
$env:PUNDIRA_DEMO_ONLY="true"
pnpm dev
```

Untuk kembali ke mode pribadi lokal, hentikan server, hapus environment variable
di sesi terminal tersebut (`Remove-Item Env:PUNDIRA_DEMO_ONLY`), lalu jalankan
kembali.

Untuk hosting publik selain Vercel, tetapkan `PUNDIRA_DEMO_ONLY=true` saat build
dan runtime. Pada Vercel, demo-only aktif otomatis karena versi saat ini belum
memiliki autentikasi. Mode demo tidak membuka SQLite pribadi, tidak melakukan
seed ke database, tidak menulis data, dan tidak memanggil Gemini. Jangan
mengunggah database pribadi atau API key ke deployment demo. Mode pribadi
tetap hanya untuk penggunaan lokal sampai autentikasi dan isolasi akun tersedia.

### Navigasi transaksi dan tema

Daftar transaksi dan buku besar menampilkan maksimal sepuluh catatan per
halaman. Filter bulan buku besar tidak mengubah saldo berjalan yang dihitung
dari riwayat lengkap. Antarmuka mengikuti preferensi terang/gelap sistem dan
menyesuaikan kontras logo yang sama.
