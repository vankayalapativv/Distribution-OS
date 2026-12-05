import { describe, expect, it } from "vitest";
import { makeSql } from "../test/sql-mock";
import { getCustomerPromiseTrail } from "./customer-promise-trail";

describe("getCustomerPromiseTrail", () => {
  it("anchors on the last collection and lists the visits since it, newest-first, with each note", async () => {
    const sql = makeSql({
      promise_trail_anchor: [{ amount: "5000", mode: "cash", date: "2026-11-07" }],
      promise_trail_visits: [
        { id: "v2", visitDate: "2026-12-05", note: "Thursday payment sir", orderCode: null },
        { id: "v1", visitDate: "2026-11-21", note: "Monday payment sir", orderCode: null },
      ],
    });

    const trail = await getCustomerPromiseTrail(sql, "c1");

    expect(trail.anchor).toEqual({ amount: 5000, mode: "cash", date: "2026-11-07" });
    expect(trail.visits).toEqual([
      { id: "v2", visitDate: "2026-12-05", note: "Thursday payment sir", orderCode: null },
      { id: "v1", visitDate: "2026-11-21", note: "Monday payment sir", orderCode: null },
    ]);
  });

  it("returns a null anchor and all visits when the customer has never had a collection", async () => {
    const sql = makeSql({
      promise_trail_anchor: [],
      promise_trail_visits: [
        { id: "v1", visitDate: "2026-10-29", note: "Today evening payment sir", orderCode: null },
      ],
    });

    const trail = await getCustomerPromiseTrail(sql, "c1");

    expect(trail.anchor).toBeNull();
    expect(trail.visits).toHaveLength(1);
    expect(trail.visits[0].note).toBe("Today evening payment sir");
  });

  it("falls back to the linked order code when a visit has no note, blanks a whitespace note, and converts a Date anchor", async () => {
    const sql = makeSql({
      promise_trail_anchor: [{ amount: "1200.50", mode: "upi", date: new Date("2026-11-01T00:00:00.000Z") }],
      promise_trail_visits: [
        { id: "v2", visitDate: "2026-11-10", note: "   ", orderCode: "ORD-9" },
        { id: "v1", visitDate: "2026-11-05", note: null, orderCode: null },
      ],
    });

    const trail = await getCustomerPromiseTrail(sql, "c1");

    expect(trail.anchor).toEqual({ amount: 1200.5, mode: "upi", date: "2026-11-01" });
    // whitespace-only note is dropped; the order code carries the row
    expect(trail.visits[0]).toEqual({ id: "v2", visitDate: "2026-11-10", note: null, orderCode: "ORD-9" });
    // no note, no order → both null (row still shown, as a dated "—")
    expect(trail.visits[1]).toEqual({ id: "v1", visitDate: "2026-11-05", note: null, orderCode: null });
  });

  it("queries the anchor then the visits (two tagged statements)", async () => {
    const sql = makeSql({ promise_trail_anchor: [], promise_trail_visits: [] });
    await getCustomerPromiseTrail(sql, "c1");
    expect(sql.calls.map((c) => c.tag)).toEqual(["promise_trail_anchor", "promise_trail_visits"]);
  });
});
