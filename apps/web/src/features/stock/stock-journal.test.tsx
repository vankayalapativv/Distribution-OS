import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { KpiRow, groupActivity, byNewest } from "./stock-journal";

// groupActivity operates on the internal ActivityItem shape; this builds a minimal one.
type Item = Parameters<typeof groupActivity>[0][number];
function act(p: Partial<Item> & Pick<Item, "id" | "kind" | "date">): Item {
  return {
    refId: p.id, docNumber: p.docNumber ?? p.id, primary: p.primary ?? "", secondary: "", detail: "", locationName: p.locationName ?? "Main",
    ...p,
  } as Item;
}

describe("groupActivity — collapse split stock-ins / opening entries", () => {
  it("collapses ≥2 GRNs sharing a supplier invoice at one godown into one row", () => {
    const items = [
      act({ id: "g1", kind: "grn", date: "2026-06-01", reference: "INV-1", locationId: "L1", value: 100, lineCount: 1, amount: "₹100" }),
      act({ id: "g2", kind: "grn", date: "2026-06-01", reference: "INV-1", locationId: "L1", value: 250, lineCount: 1, amount: "₹250" }),
    ];
    const out = groupActivity(items);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ groupKind: "grn-group", groupKey: "INV-1", value: 350, lineCount: 2, docNumber: "INV-1" });
    expect(out[0].detail).toBe("2 stock-ins · 2 lines");
  });

  it("anchors a multi-date same-invoice group to its earliest member's date", () => {
    const items = [
      act({ id: "g2", kind: "grn", date: "2026-06-03", reference: "INV-1", locationId: "L1", value: 100, lineCount: 1 }),
      act({ id: "g1", kind: "grn", date: "2026-06-01", reference: "INV-1", locationId: "L1", value: 100, lineCount: 1 }),
    ];
    const out = groupActivity(items);
    expect(out).toHaveLength(1);
    expect(out[0].date).toBe("2026-06-01"); // matches the combined drawer (API orders by created_at asc)
  });

  it("keeps GRNs with different invoices separate, and passes a lone invoice through unchanged", () => {
    const items = [
      act({ id: "g1", kind: "grn", date: "2026-06-02", reference: "INV-1", locationId: "L1", value: 100, lineCount: 1 }),
      act({ id: "g2", kind: "grn", date: "2026-06-01", reference: "INV-2", locationId: "L1", value: 250, lineCount: 1 }),
    ];
    const out = groupActivity(items);
    expect(out).toHaveLength(2);
    expect(out.every((i) => i.groupKind === undefined)).toBe(true);
  });

  it("does not group GRNs with no supplier invoice number", () => {
    const items = [
      act({ id: "g1", kind: "grn", date: "2026-06-01", reference: null, locationId: "L1", value: 100, lineCount: 1 }),
      act({ id: "g2", kind: "grn", date: "2026-06-01", reference: null, locationId: "L1", value: 250, lineCount: 1 }),
    ];
    const out = groupActivity(items);
    expect(out).toHaveLength(2);
  });

  it("collapses ≥2 opening entries on the same date + godown into one row", () => {
    const items = [
      act({ id: "L1__2026-06-01T09:00:00.000Z", kind: "opening", date: "2026-06-01", locationId: "L1", value: 500, lineCount: 3, amount: "₹500", docNumber: "OPEN-20260601" }),
      act({ id: "L1__2026-06-01T10:00:00.000Z", kind: "opening", date: "2026-06-01", locationId: "L1", value: 300, lineCount: 2, amount: "₹300", docNumber: "OPEN-20260601" }),
    ];
    const out = groupActivity(items);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ groupKind: "opening-group", groupKey: "2026-06-01", value: 800, lineCount: 5 });
    expect(out[0].detail).toBe("2 entries · 5 lines");
  });

  it("leaves non-groupable kinds (transfer/sale) untouched and preserves order", () => {
    const items = [
      act({ id: "t1", kind: "transfer", date: "2026-06-03" }),
      act({ id: "g1", kind: "grn", date: "2026-06-02", reference: "INV-1", locationId: "L1", value: 100, lineCount: 1 }),
      act({ id: "g2", kind: "grn", date: "2026-06-02", reference: "INV-1", locationId: "L1", value: 100, lineCount: 1 }),
      act({ id: "s1", kind: "sale", date: "2026-06-01" }),
    ];
    const out = groupActivity(items);
    expect(out.map((i) => i.kind)).toEqual(["transfer", "grn", "sale"]);
    expect(out[1].groupKind).toBe("grn-group");
  });
});

const summary = { skuCount: 14, totalLitres: 465, belowReorder: 0, stockValue: 181588.49 };

describe("KpiRow — Value of current stock card", () => {
  it("renders the landed-cost value, rounded, with Indian grouping", () => {
    render(<KpiRow summary={summary} loading={false} scope="across 4 godowns" onGodown={vi.fn()} onLow={vi.fn()} />);
    expect(screen.getByText("Value of current stock")).toBeInTheDocument();
    // 181588.49 → Math.round → ₹1,81,588 (en-IN grouping)
    expect(screen.getByText("₹1,81,588")).toBeInTheDocument();
  });

  it("shows '—' for a zero value (no costed stock), like the litres card", () => {
    render(<KpiRow summary={{ ...summary, stockValue: 0 }} loading={false} scope="across 4 godowns" onGodown={vi.fn()} onLow={vi.fn()} />);
    const label = screen.getByText("Value of current stock");
    // The value sits in the sibling line below the label within the same card.
    expect(label.parentElement?.textContent).toContain("—");
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
  });

  it("shows no value while loading", () => {
    render(<KpiRow summary={undefined} loading={true} scope="across 4 godowns" onGodown={vi.fn()} onLow={vi.fn()} />);
    expect(screen.getByText("Value of current stock")).toBeInTheDocument();
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
  });
});

describe("byNewest — feed ordering across mixed date formats", () => {
  it("orders newest day first regardless of ISO vs YYYY-MM-DD date format", () => {
    const rows = [
      act({ id: "grn", kind: "grn", date: "2026-06-04T00:00:00.000Z", docNumber: "GRN-1" }), // ISO (API)
      act({ id: "sale", kind: "sale", date: "2026-06-05", docNumber: "SA-1" }),               // YYYY-MM-DD
      act({ id: "old", kind: "opening", date: "2026-06-01T00:00:00.000Z", docNumber: "OPEN-1" }),
    ];
    const sorted = [...rows].sort(byNewest);
    expect(sorted.map((r) => r.id)).toEqual(["sale", "grn", "old"]); // 05 > 04 > 01 by day
  });

  it("treats same-day rows as a day tie regardless of format, then breaks by docNumber", () => {
    // A sale and a GRN on the same calendar day must tie on day (not be ordered by string length),
    // so the docNumber tiebreak decides — 'SA-1' > 'GRN-1' descending.
    const sameDay = [
      act({ id: "grn", kind: "grn", date: "2026-06-04T00:00:00.000Z", docNumber: "GRN-1" }),
      act({ id: "sale", kind: "sale", date: "2026-06-04", docNumber: "SA-1" }),
    ];
    expect([...sameDay].sort(byNewest).map((r) => r.id)).toEqual(["sale", "grn"]);
    expect([...sameDay].reverse().sort(byNewest).map((r) => r.id)).toEqual(["sale", "grn"]); // order-stable
  });
});
