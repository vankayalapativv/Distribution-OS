import { describe, expect, it } from "vitest";
import { activityRef, type ActivityRefSource } from "./activity-shared";

function src(p: Partial<ActivityRefSource>): ActivityRefSource {
  return { kind: "sale", refId: null, groupKind: null, groupKey: null, locationId: null, ...p };
}

describe("activityRef — row → detail ref", () => {
  it("maps a grn-group row to the combined stock-in view (invoiceNo + locationId)", () => {
    const ref = activityRef(src({ kind: "grn", groupKind: "grn-group", groupKey: "INV-9", locationId: "L1" }));
    expect(ref).toEqual({ kind: "grn-group", invoiceNo: "INV-9", locationId: "L1" });
  });

  it("maps an opening-group row to the combined opening view (date + locationId)", () => {
    const ref = activityRef(src({ kind: "opening", groupKind: "opening-group", groupKey: "2026-06-01", locationId: "L1" }));
    expect(ref).toEqual({ kind: "opening-group", date: "2026-06-01", locationId: "L1" });
  });

  it("maps a plain row to its own doc (kind + refId)", () => {
    expect(activityRef(src({ kind: "sale", refId: "i1" }))).toEqual({ kind: "sale", id: "i1" });
    expect(activityRef(src({ kind: "transfer", refId: "t1" }))).toEqual({ kind: "transfer", id: "t1" });
  });

  it("falls back to empty strings when a grouped row is missing its key / location", () => {
    expect(activityRef(src({ kind: "grn", groupKind: "grn-group" }))).toEqual({ kind: "grn-group", invoiceNo: "", locationId: "" });
    expect(activityRef(src({ kind: "sale", refId: null }))).toEqual({ kind: "sale", id: "" });
  });
});
