import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { nearExpiryColumns, nearExpirySkeleton } from "./stock-near-expiry-columns";
import type { NearExpiryRow } from "./stock-api";

const near = (over: Partial<NearExpiryRow> = {}): NearExpiryRow => ({
  id: "n1", productName: "ARZOL GO GEAR EP 80W-90", packSizeLitres: 1, unit: "litres", brand: "Arzol",
  batchNumber: "B-77", expiryDate: "2027-03-01", rate: 1234, qtyUnits: 10,
  rackNo: "R1", shelfNo: "S2", binNo: "B3", grnNumber: "GRN-9", receivedDate: "2026-01-01",
  supplierName: "Acme", locationId: "l1", locationName: "Main", daysToExpiry: 90, onHandQty: 10, ...over,
});

type CellFn = (ctx: { row: { original: NearExpiryRow } }) => ReactNode;
function renderCell(col: ColumnDef<NearExpiryRow>, row: NearExpiryRow) {
  return render(<>{(col as unknown as { cell: CellFn }).cell({ row: { original: row } })}</>);
}
const byId = (id: string) => nearExpiryColumns.find((c) => (c as { id?: string }).id === id)!;

describe("nearExpiryColumns", () => {
  it("has eight columns with a matching skeleton", () => {
    expect(nearExpiryColumns).toHaveLength(8);
    expect(nearExpirySkeleton).toHaveLength(8);
  });

  it("renders product (pack + brand), batch, rate and on-hand", () => {
    renderCell(byId("product"), near());
    expect(screen.getByText("ARZOL GO GEAR EP 80W-90")).toBeInTheDocument();
    expect(screen.getByText("1 L · Arzol")).toBeInTheDocument();
    renderCell(byId("batch"), near());
    expect(screen.getByText("B-77")).toBeInTheDocument();
    renderCell(byId("rate"), near());
    expect(screen.getByText("1,234")).toBeInTheDocument();
    renderCell(byId("onHand"), near());
    expect(screen.getByText("10")).toBeInTheDocument();
  });

  it("renders the product without a brand suffix when brand is absent", () => {
    renderCell(byId("product"), near({ brand: null }));
    expect(screen.getByText("1 L")).toBeInTheDocument();
    expect(screen.queryByText(/·/)).not.toBeInTheDocument();
  });

  it("falls back to a dash for a missing batch and rate", () => {
    const { unmount } = renderCell(byId("batch"), near({ batchNumber: null }));
    expect(screen.getByText("—")).toBeInTheDocument();
    unmount();
    renderCell(byId("rate"), near({ rate: null }));
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("renders days-left in each tone: future, soon and expired", () => {
    const { unmount: u1 } = renderCell(byId("days"), near({ daysToExpiry: 90 }));
    expect(screen.getByText("90d")).toBeInTheDocument();
    u1();
    const { unmount: u2 } = renderCell(byId("days"), near({ daysToExpiry: 20 }));
    expect(screen.getByText("20d")).toBeInTheDocument();
    u2();
    renderCell(byId("days"), near({ daysToExpiry: -4 }));
    expect(screen.getByText("expired 4d")).toBeInTheDocument();
  });

  it("renders the location with rack/shelf/bin parts, and only the name when none", () => {
    const { unmount } = renderCell(byId("location"), near());
    expect(screen.getByText("Main")).toBeInTheDocument();
    expect(screen.getByText("Rack R1 · Shelf S2 · Bin B3")).toBeInTheDocument();
    unmount();
    renderCell(byId("location"), near({ rackNo: null, shelfNo: null, binNo: null }));
    expect(screen.getByText("Main")).toBeInTheDocument();
    expect(screen.queryByText(/Rack/)).not.toBeInTheDocument();
  });

  it("renders the source GRN and the expiry month-year", () => {
    renderCell(byId("source"), near());
    expect(screen.getByText("GRN-9")).toBeInTheDocument();
    renderCell(byId("expiry"), near());
    expect(screen.getByText(/2027/)).toBeInTheDocument();
  });

  it("skeleton cells all render", () => {
    nearExpirySkeleton.forEach((c) => {
      const { container, unmount } = render(<>{c()}</>);
      expect(container.firstChild).not.toBeNull();
      unmount();
    });
  });
});
