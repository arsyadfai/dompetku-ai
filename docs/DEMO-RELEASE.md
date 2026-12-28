# Pundira — Portfolio demo release

## Scope
The public non-commercial demonstration contains generated fictional records only. No Supabase credentials, AI provider keys, real financial records, or test accounts are required. Vercel demo mode remains forced; all mutation APIs return 403. The private account beta is a separate release gate.

- Root landing: /; dashboard: /dashboard. Legacy preview URLs redirect to /.
- Demo: up to 54 generated transactions over six months, budgets, savings goals, reports, and local analysis.
- PWA: web manifest, 192/512 px icons, standalone dashboard entry; internet required. No service worker caches private transactions, authentication, or account content.
- Deploy a clean tracked-source snapshot (never upload .env.local or data/). Node 22.x, pnpm 10.27.0, Hobby only.
- Before launch verify HTTPS, landing and demo routes, manifest/icons, synthetic API data, all mutation guards, and responsive browser UI.
- Real-data production requires a separately approved configuration, policies, backup/restore, security review and hosted auth checks; do not remove the Vercel demo guard.

## Follow-on iterations
1. Multi-wallet plus user-defined income/expense categories. Opening balances, transfers excluded from income/expenses, archive categories without deleting history.
2. Browser receipt OCR: no permanent receipt image retention; editable draft, wallet/category selection, explicit confirmation.
3. Telegram account linking, text and receipt drafts; enforce ownership, replay protection, size/rate limits and explicit confirmation. Measure hosted OCR cost before activation.
4. Consider WhatsApp only after budget and platform requirements are reviewed.

## Local release validation (2026-12-28)
TypeScript, lint, 94 automated tests passed (2 existing live staging checks skipped), production demo build passed. HTTP locally: landing 200 with linked manifest, demo-only API with 54 synthetic transactions as of test date, budget/goals 200, write blocked 403, manifest standalone starts at /dashboard, both icon dimensions verified. Hosted verification pending.
## Security verification
- pnpm audit --prod: zero known advisories at verification time (120 dependencies).
- Production demo headers: deny framing, nosniff, no-referrer, disable camera/mic/geolocation, CSP restrict connections and scripts to this origin; inline scripts/styles needed by static Next hydration and motion are permitted. No claim of complete XSS immunity.
- Local production HTTP checks: 12 financial mutations and 3 auth endpoints returned 403; analysis returned local demo only; .env.local, .git/config and example database path returned 404.
- Browser 1440/390/320: no overflow or console errors; PWA manifest/installability errors empty. Test hosted deployment with node scripts/qa-demo-http.mjs https://<demo-domain> (only for the public read-only demo).
- Private-data launch remains separate: CSP review, rate limits, backup/restore, privacy/terms and hosted auth checks before accepting any real records.