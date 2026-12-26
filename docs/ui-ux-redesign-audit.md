# Pundira UI redesign: audit and design decisions

## Audit snapshot (2026-12-24)

### Verified frontend structure
- `src/app/page.tsx` owns the single App Router page and seven in-page views: Ikhtisar, Transaksi, Anggaran, Target tabungan, Buku besar, Laporan, and Analis keuangan. It is a Client Component because it owns view selection, transaction search/filter, CRUD dialogs, and async transaction loading. Navigation is local state, so the redesign preserves these routes and their behavior.
- `src/app/planning.tsx` contains the budget, savings-goal, contribution, and dashboard-planning views. It calls the existing `/api/budgets`, `/api/goals`, and contribution APIs. The redesign keeps these contracts and current database model.
- `src/app/globals.css` contains multiple generations of styles and appended overrides. Existing variables include `--paper`, `--white`, `--ink`, `--muted`, `--line`, `--green`, `--green-soft`, and spacing aliases; current CSS mixes compact legacy styling with later rounded, blue planning styles. The page has CSS-built actual-data bar charts; no chart package is installed.
- `src/app/layout.tsx` already loads Geist and Geist Mono through `next/font/google`. Reuse these fonts; Geist Mono is assigned to financial values and references, while Geist handles Indonesian editorial copy.
- `src/lib/db.ts` confirms transaction fields `id`, `type`, `amount`, `category`, `description`, and `date`; goals and contributions expose their existing persisted values through API shapes used by `planning.tsx`.
- The analyzer in `src/app/page.tsx` sends one POST to `/api/analyze`, has a 15-second timeout, and falls back to an actual-data local summary. The API is a single non-streaming Gemini `generateContent` request. There is no supported user prompt, chat, history, or streaming contract. The redesign will label its coverage honestly and will not imply these capabilities.
- The installed app uses Next.js 16.5.3 App Router. The installed `use-client` guide confirms hooks and browser interactivity belong in Client Components; existing interactive page/planning boundaries are retained.
- `motion`, Lucide React, and Recharts were not installed at audit time. Existing inline SVG paths provide a small consistent icon set. Add only `motion` for lightweight state transitions; no icon/chart library is needed.

### Existing state behavior to preserve and refine
- Transaction list: initial loading, API error with retry, populated rows, and a zero-result/first-run row; search and type/category/month filters remain functional.
- Budget: loading, fetch error, empty month, populated categories, near-limit, and over-limit. Keep real calculated spending and CRUD.
- Savings: loading, fetch error, empty first-run, populated goals, contribution history, and completed/over-target progress. Keep CRUD and contributions separate from transaction totals.
- Reports: selectable month/range and real transaction-derived totals; empty categories and zero-value periods need an explicit empty/zero state.
- Analyst: no transactions, local summary, AI request loading, upstream failure/local fallback, and successful Gemini summary. No simulated streaming or chat history.
- Forms/dialogs: retain validation and CRUD; distinguish submit-in-progress, inline error, success toast, and cancel/close paths.

## Design system (fixed before component edits)

### Direction
Swiss Editorial + Interactive Fintech Intelligence: an ink-on-neutral-paper workspace with strict typographic hierarchy, open asymmetric grids, visible hairline rules, tabular financial figures, and one restrained blue action color. Use editorial labels as navigational context and financial values as the dominant content. No gradients, glass effects, fake metrics, or excessive rounded cards.

### Verified and selected tokens
The installed UI UX Pro Max search for personal-finance tracker palettes returned an ink/white/neutral system with blue `#2563EB` as its accent. This fits the brief better than its separate glass/dark suggestion, which is rejected. Map it to semantic CSS variables in `globals.css`:
- canvas `#FAFAFA`, surface `#FFFFFF`, ink `#18181B`, secondary ink `#52525B`, muted `#71717A`, rule `#E4E4E7`, accent `#2563EB`, positive `#047857`, caution `#A16207`, negative `#B91C1C`.
- Existing locally-loaded Geist/Geist Mono (`layout.tsx`) remain the sans and data families. Use Geist for display/body and Geist Mono with tabular numerals for amounts, IDs, and chart scales.
- Spacing follows 4/8px increments; corners stay mostly 2–6px, with circular forms limited to avatars/status marks. Dividers replace repetitive outlined cards. Shadows are reserved for overlays.
- Responsive composition: 232px expanded sidebar, 68px icon rail, a 12-column-feeling asymmetric dashboard (roughly 1.3:0.7 for cash flow and category breakdown), and a single-column mobile layout with an off-canvas drawer. At 375px, keep controls at least 44px tall and tables horizontally scrollable with labels intact.

### Interaction rules
- Add Motion for React only for page content opacity/short vertical entry, sidebar width/label transitions and selected-nav marker, drawer/modal entry, and data progress changes. Use `MotionConfig reducedMotion="user"`; keep CSS reduced-motion fallback. No scroll effects or perpetual animation.
- Make navigation, filters, dialogs, save states, retry states, and actionable empty-state CTAs work with keyboard and visible focus. Keep icon-only controls named and expanded/selected state exposed.
- Charts continue to plot actual API data. Expose values on focus/hover and a textual/table equivalent; never generate filler data. Keep existing chart primitive because there is no chart dependency to reuse.
- AI topic shortcuts must map to actual evidence/sections or a supported request. Since `/api/analyze` has no prompt input, do not present them as custom AI prompts. Provide transparent data coverage, actual transaction evidence, and request/fallback states instead.

## Reference grounding
- Copilot Money dashboard patterns reviewed: net-income/cash-flow summary, recent transactions and budget highlights, with paths into more detail. Source: https://help.copilot.money/en/articles/6045480-dashboard-tab-overview
- Monarch Money patterns reviewed: separate dashboard widgets, budgets, goals, reports; cash-flow categories can expose underlying transactions, and time range supports comparisons. Sources: https://help.monarch.com/hc/en-us/articles/20504904768020-Cash-Flow and https://help.monarch.com/hc/en-us/articles/360048393272-Getting-Started-with-Monarch
- Lunch Money stats/trends patterns reviewed: period-aware financial statistics and trend visualizations. Source: https://lunchmoney.app/features/stats-trends/
- Applied only structural patterns (period context, drill-down, readable figures and evidence) without borrowing any brand identity.
- React Bits source was checked through its GitHub source link; the raw TiltedCard file could not be fetched in this environment. No React Bits effect was adopted because parallax/particle/decorative motion would not improve comprehension of the ledger. The existing inline SVG icon primitive is adequate, so no React Bits dependency is needed.

## Anti-slop review checklist for implementation
- Confirm every metric comes from existing transactions/budget/goal API values; no mock statistics.
- Confirm every visible control has an implemented action or is clearly non-interactive text.
- Confirm each page supports loading, empty, error, and populated data states where applicable.
- Confirm AI copy states only the existing one-shot analysis and local fallback behavior.
- Confirm grid rules, type roles, separators, and status colors use semantic tokens consistently.
- Confirm 375px/mobile drawer, keyboard focus, reduced motion, and table overflow are addressed.

## Revision implementation (2026-12-26)

The branch builds on the existing application and keeps its API routes, database
schema, validation, financial calculations, and existing tests intact.

- **Visual system:** retain the deep green / warm off-white / terracotta brand
  used in the current application, and preserve the square (zero-radius)
  card geometry. Use one brand wordmark in the desktop sidebar and one on
  mobile. The existing Pundira symbol and AI badge remain in Analis keuangan.
- **Dashboard:** retain actual balances, give chart bars a labeled numerical
  scale, and show category shares relative to the current month's total.
  Zero periods are not represented by fake bars. The new-user view supplies
  a direct transaction action and an optional, clearly labeled illustration
  that never writes example transactions. Existing budget and goal summaries
  remain accessible even before any transactions are recorded.
- **Responsive UI:** prioritize the main balance, convert transactions to
  readable mobile rows (including their reference and edit/delete actions),
  and use five mobile navigation choices. Lainnya opens the existing
  full-navigation drawer with keyboard dismissal and focus restoration.
- **Analyst:** place the same report-period selector adjacent to the analysis
  action. Changing the period starts a fresh local summary rather than
  retaining an AI report from another range. Preserve the existing API,
  timeout, evidence, and fallback behavior.
- **Accessibility:** maintain the existing dialog focus handling, use SVG
  metric icons, improve text contrast, and expose actual chart values to
  keyboard users. No new frontend dependencies.

## Mobile review follow-up (2026-12-26)

- The transaction list and ledger display at most ten records per page. Filters
  reset pagination, and the ledger has a month selector. A page or month
  selection only changes the visible rows: running balances are computed in
  chronological order across the complete transaction history first.
- Explicit system light/dark palettes preserve the square cards and brand.
  In dark mode the existing transparent wordmark and symbol receive a
  contrast-enhancing CSS treatment (including the analyst mark), retaining
  their shape and colored accent. No new logo assets or dependencies.
