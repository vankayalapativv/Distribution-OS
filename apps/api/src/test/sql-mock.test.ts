import { describe, expect, it } from "vitest";
import { calledTag, makeSql } from "./sql-mock";

describe("makeSql unsafe fragments", () => {
  it("awaited standalone, resolves by the text's /* tag */ (real neon's unsafe is awaitable)", async () => {
    const sql = makeSql({ frag_probe: [{ n: 1 }] });

    const rows = await sql.unsafe("/* frag_probe */ select 1 as n");

    expect(rows).toEqual([{ n: 1 }]);
    // Standalone unsafe is NOT recorded as its own call (only interpolation /
    // tagged-template / query paths push to calls).
    expect(calledTag(sql, "frag_probe")).toBe(false);
  });

  it("interpolated into a parent query, is spliced into the recorded SQL (not a bound param)", async () => {
    const sql = makeSql({ parent: [{ ok: true }] });
    const frag = sql.unsafe("greatest(col, 0)");

    await sql`/* parent */ select ${frag} as expr where id = ${"x1"}`;

    const call = sql.calls.find((c) => c.tag === "parent");
    expect(call?.text).toContain("greatest(col, 0)");
    // the fragment is inlined textually; only the non-fragment value is a param
    expect(call?.params).toEqual(["x1"]);
  });
});
