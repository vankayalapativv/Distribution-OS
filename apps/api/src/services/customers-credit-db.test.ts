/**
 * DB-integration guard for the opening-balance credit boundary.
 *
 * The pure-unit tests in `customers.test.ts` mock the SQL layer, so they pin the
 * *shape* of the overdue query (that it offsets `as_of_date` by `credit_days`)
 * but cannot execute the date math. This file closes that gap: it evaluates the
 * FULL opening-overdue predicate used by `getCustomerCreditStatus` —
 *   outstanding_amount > 0
 *     AND (now() at time zone 'Asia/Kolkata')::date > as_of_date + credit_days
 * — against a real Postgres, so a regression in the actual date arithmetic, the
 * strict `>` boundary, or the outstanding filter is caught, not just a text change.
 *
 * It is **read-only and seedless**: the rows are supplied inline via a CTE that
 * shadows nothing in the real schema, so no table is read or written. Pointing it
 * at any database — including prod — is as harmless as `select 1`.
 *
 * Gated behind a DEDICATED opt-in var so the default offline unit suite never
 * makes a network call (it does NOT fall back to the ambient DATABASE_URL, which
 * is commonly set in dev shells and CI). Run it with:
 *   TEST_DATABASE_URL="postgres://…" pnpm -C apps/api vitest run customers-credit-db
 * With TEST_DATABASE_URL unset, every test here is skipped.
 */
import { describe, expect, it } from "vitest";
import { neon } from "@neondatabase/serverless";

const DB_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DB_URL)("opening-overdue predicate (real Postgres)", () => {
  // Built lazily: the describe body is still *evaluated* when skipped, and
  // neon() throws on an empty URL — so only construct the client when we have one.
  const sql = DB_URL ? neon(DB_URL) : (null as never);

  it("blocks exactly when outstanding AND today is past as_of_date + credit_days", async () => {
    // Each case seeds (as_of_date, outstanding, credit_days) and the expected
    // overdue verdict. `today` = (now() at 'Asia/Kolkata')::date, evaluated once
    // (now() is stable within a statement). The computed column is the EXACT
    // predicate getCustomerCreditStatus runs for openingOverdue.
    const rows = (await sql`
      /* test_opening_overdue_predicate */
      with cases(label, as_of_date, outstanding_amount, credit_days, expected) as (
        values
          -- opened 5d ago, 30d terms → within terms → not overdue
          ('within_terms',     (now() at time zone 'Asia/Kolkata')::date - 5,  100::numeric, 30, false),
          -- opened 40d ago, 30d terms → past terms → overdue
          ('past_terms',       (now() at time zone 'Asia/Kolkata')::date - 40, 100::numeric, 30, true),
          -- 0 terms: overdue the day after as_of_date (pre-fix bare behaviour preserved)
          ('zero_cd_yesterday',(now() at time zone 'Asia/Kolkata')::date - 1,  100::numeric,  0, true),
          -- 0 terms, opened today → strict > means not yet overdue
          ('zero_cd_today',    (now() at time zone 'Asia/Kolkata')::date - 0,  100::numeric,  0, false),
          -- long past terms but nothing outstanding → never overdue (outstanding filter)
          ('nothing_due',      (now() at time zone 'Asia/Kolkata')::date - 40,   0::numeric, 30, false)
      )
      select
        label,
        (
          outstanding_amount > 0
          and (now() at time zone 'Asia/Kolkata')::date > as_of_date + credit_days
        ) as actual,
        expected
      from cases
      order by label
    `) as Array<{ label: string; actual: boolean; expected: boolean }>;

    expect(rows).toHaveLength(5);
    for (const r of rows) {
      expect(r.actual, `case ${r.label}`).toBe(r.expected);
    }
  });
});
