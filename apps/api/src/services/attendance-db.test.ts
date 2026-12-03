/**
 * DB-integration guard for the attendance per-session derivation.
 *
 * The pure-unit tests in `attendance.test.ts` mock the SQL layer, so they pin the
 * mapping (endAuto / present / numeric coercion) but CANNOT execute the SQL in
 * `SESSION_ROWS_SQL` — the `eff_end` logic, the per-user `uc` cutoff join, the
 * timezone/hour-24 arithmetic, and the `sql.unsafe` composition. This file closes
 * that gap: it runs the EXACT exported `SESSION_ROWS_SQL` against a real Postgres
 * and asserts `eff_end` for every branch —
 *
 *   manual end            → eff_end = ended_at (verbatim)
 *   un-ended, past cutoff  → eff_end = the role cutoff instant (SE 20:00 IST)
 *   un-ended, future day   → eff_end = null (cutoff not yet reached)
 *   started after cutoff   → eff_end = null (the backward-end guard)
 *   Logistics, past day    → eff_end = next-IST-midnight (hour-24 rollover)
 *
 * so a regression in the shared cutoff rule or the composition is caught, not
 * just a text change.
 *
 * It is **read-only and seedless**: the three real tables the fragment reads
 * (gps_tracking_sessions, user_roles, roles) are shadowed by inline CTEs of the
 * same name, so no table is read or written. Pointing it at any database —
 * including prod — is as harmless as `select 1`.
 *
 * Gated behind a DEDICATED opt-in var so the default offline unit suite never
 * makes a network call (it does NOT fall back to the ambient DATABASE_URL). Run:
 *   TEST_DATABASE_URL="postgres://…" pnpm -C apps/api vitest run attendance-db
 * With TEST_DATABASE_URL unset, every test here is skipped.
 */
import { describe, expect, it } from "vitest";
import { neon } from "@neondatabase/serverless";
import { SESSION_ROWS_SQL } from "./attendance";

const DB_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DB_URL)("attendance SESSION_ROWS_SQL eff_end (real Postgres)", () => {
  const sql = DB_URL ? neon(DB_URL) : (null as never);
  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));

  it("derives eff_end for every branch (manual / past cutoff / future / backward / Logistics)", async () => {
    const rows = (await sql`
      /* test_attendance_eff_end */
      with roles(id, code) as (
        values (1, 'SALES_EXECUTIVE'), (2, 'LOGISTICS')
      ),
      user_roles(user_id, role_id) as (
        values ('11111111-1111-1111-1111-111111111111'::uuid, 1),
               ('22222222-2222-2222-2222-222222222222'::uuid, 2)
      ),
      gps_tracking_sessions(user_id, session_date, started_at, ended_at, ended_reason, start_odometer, end_odometer, total_distance_km, timezone) as (
        values
          -- A: SE, past day, un-ended → eff_end = 20:00 IST of that day (14:30Z)
          ('11111111-1111-1111-1111-111111111111'::uuid, date '2020-01-01', timestamptz '2020-01-01T03:30:00Z', null::timestamptz, null::text, null::int, null::int, null::numeric, 'Asia/Kolkata'::text),
          -- B: SE, far-future day, un-ended → cutoff not reached → null
          ('11111111-1111-1111-1111-111111111111'::uuid, date '2999-01-01', timestamptz '2999-01-01T03:30:00Z', null, null, null, null, null, 'Asia/Kolkata'),
          -- C: SE, manual end → eff_end = ended_at verbatim
          ('11111111-1111-1111-1111-111111111111'::uuid, date '2020-01-02', timestamptz '2020-01-02T03:30:00Z', timestamptz '2020-01-02T05:00:00Z', 'manual', null, null, null, 'Asia/Kolkata'),
          -- D: SE, started AFTER its cutoff, un-ended → backward-guard → null
          ('11111111-1111-1111-1111-111111111111'::uuid, date '2020-01-03', timestamptz '2020-01-03T15:00:00Z', null, null, null, null, null, 'Asia/Kolkata'),
          -- E: Logistics, past day, un-ended → hour-24 → next IST midnight (18:30Z prev day)
          ('22222222-2222-2222-2222-222222222222'::uuid, date '2020-01-01', timestamptz '2020-01-01T04:00:00Z', null, null, null, null, null, 'Asia/Kolkata')
      )
      ${sql.unsafe(SESSION_ROWS_SQL)}
      order by g.user_id, g.started_at
    `) as Array<{ started_at: unknown; eff_end: unknown }>;

    const effByStart = new Map(rows.map((r) => [iso(r.started_at), iso(r.eff_end)]));
    expect(effByStart.get("2020-01-01T03:30:00.000Z")).toBe("2020-01-01T14:30:00.000Z"); // A: 20:00 IST
    expect(effByStart.get("2999-01-01T03:30:00.000Z")).toBeNull(); // B: future cutoff
    expect(effByStart.get("2020-01-02T03:30:00.000Z")).toBe("2020-01-02T05:00:00.000Z"); // C: manual
    expect(effByStart.get("2020-01-03T15:00:00.000Z")).toBeNull(); // D: backward guard
    expect(effByStart.get("2020-01-01T04:00:00.000Z")).toBe("2020-01-01T18:30:00.000Z"); // E: next IST midnight
  });
});
