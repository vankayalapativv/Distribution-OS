# TODO — things to fix

A living worklist. Newest work at the top of each section. Move an item from
**In progress** / **Backlog** to **Done** (with the date + commit/deploy) once it
lands. Keep entries short; link the file(s) and any Claude memory that has detail.

---

## In progress / pending commit

### Ordered-oils "net" reconciliation

**Goal:** every "ordered oils" surface reports litres **net of cancellations &
returns** — short-closed remainder dropped, oil returns subtracted, floored at 0 —
and all surfaces reconcile to the same number.

- **Single source of truth.** One shared `netOilLitres(sql)` fragment in
  [`dashboard-metrics.ts`](apps/api/src/services/dashboard-metrics.ts):
  `greatest((oi.quantity_units * oi.pack_size_litres) − coalesce(<correlated sum of
  this line's oil returns>, 0), 0)`. It feeds the headline card, the per-brand
  roll-up, and the per-exec / per-order / per-customer drill-downs. This replaced
  five copy-pasted copies of the expression (review nit #3).
- **No unbounded scan.** The returns subquery is correlated and bounded to the line
  (`sri.order_item_id = oi.id`), so the old `left join (… all sales_return_items …) ret`
  derived table — which scanned every return with no bound — is gone from all five
  queries (review nit #4). Index-backed by `idx_sales_return_items_order_item`.
- **Alias safety.** `netOilLitresSql(alias)` embeds `alias` as a raw SQL identifier
  via `sql.unsafe`, so it is guarded by an identifier allowlist (`/^[a-z_][a-z0-9_]*$/i`)
  and every call site uses the hardcoded default `"oi"` — no user input reaches it.
- **SE/Targets clamp (parity).** `getOilActuals` / `getPeriodOilActualsByUser` in
  [`targets.ts`](apps/api/src/services/targets.ts) now floor each line's net at 0
  (`sum(greatest(total_litres − returns, 0))`), mirroring the dashboard's per-line
  clamp. Feeds the SE Home performance card **and** the web Targets page. (Already
  net-of-returns and cancellation-excluding; the floor just stops an over-returned
  line dragging a segment negative.)
- **SA Home label (parity).** The "Total Ordered Oils" tile sub in
  [`admin-kpi-grid-tiles.ts`](apps/mobile/src/components/home/admin-kpi-grid-tiles.ts)
  now reads `"<n> orders · net of cancellations & returns"`, matching the web card.
  SA Home already consumes the same (now-fixed) `/dashboard/metrics` API, so only the
  wording changed — no number change.

**Test infra.** The `makeSql` mock now inlines composed fragments into the recorded
query text ([`sql-mock.ts`](apps/api/src/test/sql-mock.ts)), so the SQL-text guard
tests still see `greatest(` / the correlated returns subquery. New
[`sql-mock.test.ts`](apps/api/src/test/sql-mock.test.ts) covers the fragment's two
behaviours (standalone-await via `then`, interpolation inlining).

**Verified.**
- Full API suite **1598 pass** + `tsc` clean; mobile tile tests pass, mobile `tsc`
  clean for the touched file (remaining errors are the pre-existing expo-router
  typed-route baseline).
- Live on the `development` branch: headline **209.8 L / 5 orders** == per-exec sum
  (187.5 + 11.3 + 11) == per-order sum, all matching direct SQL — proves the fragment
  composes through the enterprise-scoped client Proxy.
- 5× `/code-review` → all resolved (final pass: 1 test-coverage nit, now fixed).
- `/security-review` → clean (lone `sql.unsafe` path takes only the hardcoded `"oi"`
  alias behind the identifier allowlist; all user inputs stay bound params).

**Status.** JS-only / OTA-safe. **NOT yet committed / deployed / OTA'd — awaiting the
go-ahead.** On commit, deploy both Workers (api + web).

---

## Backlog / deferred

- **Search perf (from the punctuation-insensitive-search plan).** The normalized
  `regexp_replace(lower(col), '[^a-z0-9]', '', 'g') ILIKE '%key%'` filters are
  leading-wildcard seq scans (as the raw `ILIKE` already were). A `pg_trgm` GIN index
  on the normalized expression is the only thing that would accelerate them — out of
  scope for now; revisit if a list endpoint gets slow.

---

## Done

_(none recorded here yet — the item above moves here on commit/deploy.)_
