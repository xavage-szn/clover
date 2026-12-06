## Implementation Plan: Clover Live Market Simulation

### Summary
Clover becomes a fast-running simulated exchange for small agro projects. Bot investors and bot farmers create, fill, fund, vote on and settle projects on random, concurrent events. Investors can hold shares, equity or loans, and each investment's value moves with the project's fund flows.

### Decisions
- Three funding types: Shares (priced per share, shareholders receive dividends), Equity (stake in project value, no dividends), Loan (existing `fixed_gain`, relabelled, accrues fixed rate, repaid at maturity).
- Filters: All, New, Loans, Equity, Shares.
- Clock: real minutes. Project runtime 5 minutes to 24 hours. No "months".
- Driver: concurrent random events via a tick endpoint pinged by the open app; cron-compatible.
- Bot farmers create new opportunities at random.
- Value model: pool value = raised + injected profit - approved disbursements (booked as loss to the whole pool). Bot farmers inject profit at random.
- Voting: 1 investor = 1 vote. Passes if approvals > 50% of eligible investors after voting period ends. Abstain counts against; tie fails (flip to votes-cast in one SQL line if wanted).
- Dividends: shares only. Profit injection splits into dividend (default 40%, paid to shareholders' wallets) and retained profit (60%, raises pool).

### Why raises never complete today
- `invest()` and `respond_offer` set `funded` when raised >= requested, but there is no in-progress phase.
- No cap at the remaining amount.
- Pending offers stay open after the raise completes, money stays locked.
- `finalize_disbursement` subtracts escrow on rejection (loses money).
- Farmer never receives a withdrawable balance from approved funds.
- UI gating to be confirmed in step 1.

### Architecture
- Blockchain: none (offchain Supabase + Paystack demo).
- Contract: none. Postgres functions (security definer, row-locked, idempotent).
  - `apply_investment`: shared path for direct invests, accepted offers and bot invests. Caps at remaining, issues units, flips listing to `in_progress` when full, auto-rejects and refunds other pending offers.
  - `sim_*` service-role-only functions: spawn listing, bot invest, bot request, bot vote, inject profit, finalize votes, settle at maturity, expire unfilled raises.
- Lifecycle: pending_review -> active (raising) -> in_progress -> matured; or closed (expired unfilled, refunds).
- Money: investment moves investor balance to farmer escrow. Approved request moves escrow to farmer withdrawable balance, writes `disbursement` transaction, lowers pool.
- Settlement: equity/shares pay units x NAV per unit (can be above or below invested); loans pay principal + fixed gain. Bot-farmer profit and loan repayments are simulated system credits; human farmers inject profit from their own balance.
- Frontend: Next.js 14 + Supabase. Client `SimulationDriver` pings tick every 4-12s with jitter while tab visible. `LiveRefresh` uses Supabase realtime with polling fallback.
- Wallet: Supabase auth + in-app wallet (no ConnectKit).

### Files to Create/Modify
1. `supabase/migrations/20260104000000_sim_enums.sql`: add `shares` to `funding_model`; `in_progress`, `matured` to `listing_status` (separate file: new enum values cannot be used in same transaction).
2. `supabase/migrations/20260104000001_simulation.sql`: listings columns (duration_minutes, share_price, units_sold, pool_value, funded_at, matures_at, funding_ends_at, dividend_ratio, dividends_paid); investments (units, unit_price); minute-based voting; tables `pool_events`, `sim_state`; replaces invest, respond_offer accept branch, request_disbursement, cast_vote, finalize_disbursement; new inject_profit, settle_listing, sim_* functions; backfill; RLS; realtime.
3. `supabase/seed.mjs`: at least 6 bot farmers and 10 bot investors with funded wallets (@demo.clover.app).
4. `lib/simulation/engine.ts`: weighted random events run concurrently with Promise.allSettled.
5. `lib/simulation/templates.ts`: random titles, categories, locations, purposes, runtimes (5m, 15m, 1h, 6h, 24h).
6. `lib/simulation/valuation.ts`: NAV per unit, holder value, P/L, loan accrual, countdown helpers.
7. `app/api/sim/tick/route.ts`: tick endpoint; requires session or CRON_SECRET; `sim_state` enforces minimum gap across tabs.
8. `components/simulation/simulation-driver.tsx`: client ping loop.
9. `components/simulation/live-refresh.tsx`: realtime + polling refresh.
10. `app/(app)/layout.tsx`: mount driver and live refresh.
11. `app/api/cron/finalize/route.ts`: also settle matured projects.
12. `lib/types.ts`, `lib/constants.ts`, `lib/validations.ts`: new types, statuses, labels (Loan/Equity/Shares), duration options.
13. `lib/bots.ts`, `lib/bot-negotiation.ts`: shares listings (amount-only negotiation), minute durations, terms text.
14. `app/(app)/listings/new/new-listing-form.tsx`: choose Shares/Equity/Loan with matching fields and runtime picker.
15. `app/(app)/listings/listings-browser.tsx`, `app/(app)/invest/invest-explorer.tsx`, `components/listings/opportunities-feed.tsx`: filter chips, "New" sort and badge, type/progress/time-left on cards.
16. `app/(app)/listings/[id]/page.tsx`, `invest-panel.tsx`, `offer-form.tsx`: gate invest/offer UI to `active`; funded/in-progress dashboard (pool value, NAV, units, value, P/L, chart from pool_events, maturity countdown, dividends for shares); cap amount at remaining.
17. `app/(app)/disbursements/page.tsx`, `[id]/page.tsx`, `disbursement-actions.tsx`: Request funds and Inject profit forms for farmers; one-vote voting with live tallies, countdown, cast vote; approved funds shown in farmer available balance.
18. `app/(app)/portfolio/page.tsx`, `app/(app)/investments/page.tsx`, `components/portfolio/portfolio-analytics.tsx`: invested, current value, P/L, dividends, status, maturity.
19. `app/(app)/offers/*`, `app/(app)/my-listings/page.tsx`: new statuses and refunds on auto-rejected offers.
20. `app/(app)/admin/page.tsx`: pause/resume simulation, intensity setting, recent event log.
21. `README.md`: document simulation, tick endpoint, new migrations.

### Build Sequence
1. Read listing page, invest panel and disbursement actions; confirm why funded raises still show voting/offer UI.
2. Write both migrations (enums first, then schema, apply_investment, replaced money functions, settlement, sim_* functions, RLS, realtime, backfill); apply in Supabase; verify money functions balance.
3. Add valuation, templates, engine and the tick route; update seed for bot accounts.
4. Update types, constants, validations, bot negotiation.
5. New listing form with three funding types and runtime choices.
6. Filters and "new" badge on browser, explorer, feed.
7. Listing detail: status gating, in-progress dashboard, capped invest panel.
8. Disbursement flow: request funds, inject profit, one-vote voting, live tallies, credit to farmer available balance.
9. Portfolio and investments pages.
10. SimulationDriver and LiveRefresh in layout, admin controls, cron route, README.
11. Typecheck, seed, run simulation, watch a short project go from raising to settlement.

### Done When
- [ ] Investing the full remaining amount flips the listing to `in_progress` immediately and the invest/offer UI disappears.
- [ ] Over-investing is capped or rejected; `amount_raised` never exceeds `amount_requested`.
- [ ] Pending offers on a filled listing are auto-rejected with escrow refunded.
- [ ] With no user action, bots fill open raises and new bot opportunities of all three types appear at random.
- [ ] Filters (New, Loans, Equity, Shares) work on listings page, invest explorer and feed.
- [ ] Share and equity holders see units, current value, P/L and a chart moving with the pool.
- [ ] Only shares holders receive dividends (wallet credits + transactions); equity holders receive none.
- [ ] Bot farmers file requests during `in_progress`; investors vote one vote each; passes only with over 50% approval after the voting period.
- [ ] Approved request credits farmer available balance, writes a disbursement transaction and lowers pool value; rejected changes nothing.
- [ ] Projects mature within minutes to 24 hours; loans pay principal + gain; equity/shares pay settled value.
- [ ] Unfilled raises expire after the funding window and refund investors.
- [ ] Multiple open tabs do not double-run ticks.
- [ ] Admin can pause and resume the simulation.
- [ ] `npm run typecheck` passes.

Needs from user before building: Supabase URL and keys in `.env`, and the migrations applied.
