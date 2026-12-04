/**
 * DB-integration guard for the enterprise-purge table list.
 *
 * `PURGE_TABLES_IN_ORDER` + `RETAINED_TENANT_TABLES` are hand-maintained in
 * `platform-admin.ts`, derived once from the live FK graph. The pure-unit tests
 * mock SQL and cannot see the schema, so they can't catch the two ways this list
 * silently rots:
 *
 *   1. EXHAUSTIVENESS — someone adds a new `enterprise_id` table and forgets to
 *      list it, so a purge leaves that tenant's rows behind (data leak / FK break
 *      on a future re-use of the id).
 *   2. FK-SAFETY — a new FK makes a listed table a child of one that is deleted
 *      earlier, so the DELETE transaction throws mid-purge.
 *
 * This file closes both gaps by re-deriving the truth from `pg_constraint` /
 * `information_schema` on a real Postgres and comparing it to the constants.
 *
 * It is **read-only** (only catalog SELECTs — it never deletes anything), so
 * pointing it at any database, prod included, is as harmless as `select 1`.
 *
 * Gated behind the same dedicated opt-in var as the other DB tests; with
 * TEST_DATABASE_URL unset every test here is skipped. Run:
 *   TEST_DATABASE_URL="postgres://…" pnpm -C apps/api vitest run platform-admin-purge-db
 */
import { describe, expect, it } from "vitest";
import { neon } from "@neondatabase/serverless";
import { PURGE_TABLES_IN_ORDER, RETAINED_TENANT_TABLES } from "./platform-admin";

const DB_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DB_URL)("enterprise purge table list (real Postgres)", () => {
  const sql = DB_URL ? neon(DB_URL) : (null as never);

  it("covers every enterprise_id table exactly once as purge OR retain", async () => {
    const rows = (await sql`
      /* test_purge_tenant_tables */
      select c.table_name as t
      from information_schema.columns c
      join information_schema.tables ti
        on ti.table_name = c.table_name and ti.table_schema = 'public' and ti.table_type = 'BASE TABLE'
      where c.table_schema = 'public' and c.column_name = 'enterprise_id'
    `) as Array<{ t: string }>;
    const live = new Set(rows.map((r) => r.t));
    const purge = new Set<string>(PURGE_TABLES_IN_ORDER);
    const retain = new Set<string>(RETAINED_TENANT_TABLES);

    // No table is in both lists, and neither list names a non-existent table.
    expect([...purge].filter((t) => retain.has(t))).toEqual([]);
    expect([...purge].filter((t) => !live.has(t))).toEqual([]);
    expect([...retain].filter((t) => !live.has(t))).toEqual([]);
    // Every live tenant table is classified — a new one fails here loudly.
    expect([...live].filter((t) => !purge.has(t) && !retain.has(t))).toEqual([]);
    // No accidental duplicates in the ordered purge list.
    expect(PURGE_TABLES_IN_ORDER.length).toBe(purge.size);
  });

  it("orders deletes FK-safe: no purge table precedes a purge table it references", async () => {
    const rows = (await sql`
      /* test_purge_fk_edges */
      select con.conrelid::regclass::text as child, con.confrelid::regclass::text as parent
      from pg_constraint con
      where con.contype = 'f' and con.conrelid <> con.confrelid
    `) as Array<{ child: string; parent: string }>;
    const pos = new Map<string, number>(PURGE_TABLES_IN_ORDER.map((t, i) => [t, i]));

    // child must be deleted before parent → child's index < parent's index.
    const violations = rows
      .filter((e) => pos.has(e.child) && pos.has(e.parent))
      .filter((e) => (pos.get(e.child) as number) > (pos.get(e.parent) as number))
      .map((e) => `${e.child} after ${e.parent}`);
    expect(violations).toEqual([]);
  });

  it("no retained table references a purged table (retain rows would dangle)", async () => {
    const rows = (await sql`
      /* test_purge_retain_edges */
      select con.conrelid::regclass::text as child, con.confrelid::regclass::text as parent
      from pg_constraint con
      where con.contype = 'f' and con.conrelid <> con.confrelid
    `) as Array<{ child: string; parent: string }>;
    const purge = new Set<string>(PURGE_TABLES_IN_ORDER);
    const retain = new Set<string>(RETAINED_TENANT_TABLES);

    const bad = rows
      .filter((e) => retain.has(e.child) && purge.has(e.parent))
      .map((e) => `${e.child} → ${e.parent}`);
    expect(bad).toEqual([]);
  });
});
