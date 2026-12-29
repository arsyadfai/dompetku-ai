# Multi-wallet & kategori kustom — checkpoint staging

## Behavior
- Bank, e-wallet, tunai, dan dompet lain; saldo awal tidak dihitung sebagai pemasukan.
- Saldo dompet dihitung tepat di PostgreSQL dari saldo awal, transaksi dan transfer; angka agregat dikirim sebagai teks desimal (tidak kehilangan presisi).
- Transfer adalah satu catatan atomic dua dompet milik pengguna, bukan arus kas. Request ID unik melindungi retry.
- Transaksi lama tetap wallet_id NULL ("Belum dialokasikan"), tanpa impor, backfill atau pemindahan data diam-diam.
- 7 kategori pemasukan + 14 pengeluaran; kategori kustom bertipe dan berwarna, nama stabil, arsip tidak menghapus riwayat.
- Wallet dan kategori arsip tidak dapat dipakai untuk catatan baru; riwayat, penghitungan saldo, dan koreksi transaksi lama dipertahankan.
- Demo memakai wallet dan transfer fiktif. SQLite legacy tetap terpisah.

## Security and QA — 28 Dec 2026
- Migration wallet_categories applied only on pundira-staging, registered at 20261228114422. No customer row migration.
- Active-session RLS, ownership and composite wallet FKs, minimum grants, security-invoker wallet summary, archive guard, duplicate request constraint.
- SQL 20/20 direct PostgreSQL checks in rolled-back transaction (scripts/qa-wallet-staging.sql; pgTAP not installed on staging), 0 dummy users/sessions/wallets/transfers/categories afterward.
- 101 tests passed, 2 existing live auth tests skipped, lint, typecheck, production demo build and diff check passed.
- Demo browser 1440/390/320: 3 sample wallets, 1 transfer, 21 built-in categories, transaction wallet filter and no horizontal overflow/console errors; POST/PATCH/DELETE /api/wallets all 403.
- Security advisor: no new wallet/category finding. Existing recovery RPC security-definer warning (intentional, review before release) and disabled leaked-password protection remain production gates. No actual auth account data was read for this QA.

## Release gates still open
- Authenticated end-to-end browser/API CRUD for wallets, custom categories, transfer retry and archive using a disposable staging test account. SQL direct access tests are not the same as browser/HTTP QA.
- Host real-data beta separately from read-only public portfolio demo. Exact redirect domain, configuration fail-closed, backup/restore, rate limiting, monitoring, approved privacy/terms and live auth/isolated-user tests before accepting real records. No hosted beta or main merge performed by this checkpoint.
