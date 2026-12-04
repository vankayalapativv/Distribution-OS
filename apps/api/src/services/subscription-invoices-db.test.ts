/**
 * DB-integration guard for the subscription-invoice GST split.
 *
 * `saveSubscriptionInvoice` computes `taxable`/`gst` from the charge amount inside
 * the upsert using Postgres `numeric` (never JS float — AGENTS.md). The pure-unit
 * tests mock SQL, so they can't exercise the arithmetic itself. This file runs the
 * exact split expression on a real Postgres to lock in:
 *   - the ₹1,178.82 @ 18% split (99900 taxable + 17982 GST),
 *   - a MISSING rate falling back to 18% (coalesce(..., 1800)),
 *   - an EXPLICIT 0% rate being honoured (not forced to 18%),
 *   - taxable + gst always summing back to the exact total.
 *
 * It is read-only (one SELECT, no table touched), so pointing it at any database,
 * prod included, is as harmless as `select 1`. Gated behind the same opt-in var
 * as the other DB tests; with TEST_DATABASE_URL unset every test here is skipped:
 *   TEST_DATABASE_URL="postgres://…" pnpm -C apps/api vitest run subscription-invoices-db
 */
import { describe, expect, it } from "vitest";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

const DB_URL = process.env.TEST_DATABASE_URL;

/** The identical split the upsert in subscription-invoices.ts uses, as a bare
 *  SELECT over (amount_paisa, gst_rate_bp) with no table involved. */
async function split(sql: NeonQueryFunction<false, false>, amountPaisa: number, rateBp: number | null) {
  const [row] = (await sql`
    /* test_subinv_split */
    select
      round(${amountPaisa}::numeric / (1 + coalesce(${rateBp}::int, 1800)::numeric / 10000.0))::bigint as "taxable",
      ${amountPaisa}::bigint - round(${amountPaisa}::numeric / (1 + coalesce(${rateBp}::int, 1800)::numeric / 10000.0))::bigint as "gst"
  `) as Array<{ taxable: number; gst: number }>;
  return { taxable: Number(row.taxable), gst: Number(row.gst) };
}

describe.skipIf(!DB_URL)("subscription-invoice GST split (real Postgres numeric)", () => {
  const sql = DB_URL ? neon(DB_URL) : (null as never);

  it("splits ₹1,178.82 @ 18% into ₹999 taxable + ₹179.82 GST", async () => {
    expect(await split(sql, 117882, 1800)).toEqual({ taxable: 99900, gst: 17982 });
  });

  it("falls back to 18% when the rate is NULL (no billing config)", async () => {
    expect(await split(sql, 117882, null)).toEqual({ taxable: 99900, gst: 17982 });
  });

  it("honours an explicit 0% rate instead of forcing 18%", async () => {
    expect(await split(sql, 117882, 0)).toEqual({ taxable: 117882, gst: 0 });
  });

  it("keeps the parts summing to the total across odd amounts", async () => {
    for (const amt of [1, 99, 100, 101, 12345, 117882, 999999]) {
      const { taxable, gst } = await split(sql, amt, 1800);
      expect(taxable + gst).toBe(amt);
      expect(taxable).toBeGreaterThanOrEqual(0);
      expect(gst).toBeGreaterThanOrEqual(0);
    }
  });
});
