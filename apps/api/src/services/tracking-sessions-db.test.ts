/**
 * DB-integration guard for the tracking-session IST-day boundaries.
 *
 * The pure-unit tests in `tracking-sessions.test.ts` mock the SQL layer, so they
 * pin the *shape* of the flow (that the close fires before the INSERT) but cannot
 * execute the date arithmetic in the WHERE clauses. This file closes that gap: it
 * evaluates, against a real Postgres, the EXACT predicates the service relies on —
 *
 *   getActiveTrackingSession : session_date = (now() at 'Asia/Kolkata')::date
 *   closeStalePriorDaySessions: session_date < (now() at 'Asia/Kolkata')::date
 *
 * — plus the synthetic `ended_at` the close stamps
 *   (session_date || ' ' || lpad(cutoff,2,'0') || ':00')::timestamp
 * so a regression in the date scoping or the hour-24 → next-day-midnight rollover
 * is caught, not just a text change. If these drift, the Srikanth stale-reuse
 * data-loss bug silently returns.
 *
 * It is **read-only and seedless**: rows are supplied inline via a CTE that
 * shadows nothing in the real schema, so no table is read or written. Pointing it
 * at any database — including prod — is as harmless as `select 1`.
 *
 * Gated behind a DEDICATED opt-in var so the default offline unit suite never
 * makes a network call (it does NOT fall back to the ambient DATABASE_URL). Run:
 *   TEST_DATABASE_URL="postgres://…" pnpm -C apps/api vitest run tracking-sessions-db
 * With TEST_DATABASE_URL unset, every test here is skipped.
 */
import { describe, expect, it } from "vitest";
import { neon } from "@neondatabase/serverless";

const DB_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DB_URL)("tracking-session IST-day boundaries (real Postgres)", () => {
  // Built lazily: the describe body is still *evaluated* when skipped, and
  // neon() throws on an empty URL — so only construct the client when we have one.
  const sql = DB_URL ? neon(DB_URL) : (null as never);

  it("scopes 'active today' and 'stale prior-day' by the IST date", async () => {
    // Each case is a session_date relative to today (IST). `is_today` is the
    // getActiveTrackingSession scope; `is_stale` is the closeStalePriorDaySessions
    // scope. They must be mutually exclusive and never both true, so a session is
    // either today's live row or a prior-day row to retire — never neither-counted
    // twice nor reused across the boundary.
    const rows = (await sql`
      /* test_tracking_day_scope */
      with cases(label, session_date, expect_today, expect_stale) as (
        values
          ('today',     (now() at time zone 'Asia/Kolkata')::date,     true,  false),
          ('yesterday', (now() at time zone 'Asia/Kolkata')::date - 1, false, true),
          ('tomorrow',  (now() at time zone 'Asia/Kolkata')::date + 1, false, false)
      )
      select
        label,
        (session_date = (now() at time zone 'Asia/Kolkata')::date) as is_today,
        (session_date <  (now() at time zone 'Asia/Kolkata')::date) as is_stale,
        expect_today,
        expect_stale
      from cases
      order by label
    `) as Array<{ label: string; is_today: boolean; is_stale: boolean; expect_today: boolean; expect_stale: boolean }>;

    expect(rows).toHaveLength(3);
    for (const r of rows) {
      expect(r.is_today, `is_today ${r.label}`).toBe(r.expect_today);
      expect(r.is_stale, `is_stale ${r.label}`).toBe(r.expect_stale);
      // Mutually exclusive: never both scopes at once.
      expect(r.is_today && r.is_stale, `overlap ${r.label}`).toBe(false);
    }
  });

  it("stamps ended_at at the role cutoff, hour-24 rolling to next-day midnight (IST)", async () => {
    // The EXACT ended_at expression closeStalePriorDaySessions writes, INCLUDING
    // the `at time zone` wrap that makes it a real instant. SE (cutoff 20) → 20:00
    // IST of the session day; Logistics (cutoff 24) → the start of the NEXT IST day
    // (end of the run's day), which must not error on the literal '24:00'. Asserted
    // as the resulting UTC instant: 2026-12-01 20:00 IST = 14:30Z, and
    // 2026-12-02 00:00 IST = 2026-12-01 18:30Z.
    const [row] = (await sql`
      /* test_tracking_ended_at_rollover */
      with d(session_date) as (values (date '2026-12-01'))
      select
        ((session_date::text || ' ' || lpad(20::text, 2, '0') || ':00')::timestamp
          at time zone 'Asia/Kolkata') as se_end,
        ((session_date::text || ' ' || lpad(24::text, 2, '0') || ':00')::timestamp
          at time zone 'Asia/Kolkata') as logistics_end
      from d
    `) as Array<{ se_end: unknown; logistics_end: unknown }>;

    // Neon returns Postgres timestamptz as a JS Date; compare on the UTC instant.
    const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
    expect(iso(row.se_end)).toBe("2026-12-01T14:30:00.000Z");       // 20:00 IST
    expect(iso(row.logistics_end)).toBe("2026-12-01T18:30:00.000Z"); // next IST midnight
  });
});
