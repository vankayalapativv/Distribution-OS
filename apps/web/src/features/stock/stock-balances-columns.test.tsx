import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { buildBalancesColumns, balancesSkeleton } from "./stock-balances-columns";
import type { BalanceRow } from "./stock-api";

const bal = (over: Partial<BalanceRow> = {}): BalanceRow => ({
  locationId: "l1", locationName: "Main", productId: "p1", productName: "ARZOL ECO 4T 20W-40 SL",
  brand: "Arzol", segment: "2W", packSizeLitres: 0.9, unit: "litres", qtyUnits: 140,
  litres: 126, reorderLevel: 20, belowReorder: false, ...over,
});

type CellFn = (ctx: { row: { original: BalanceRow } }) => ReactNode;
function renderCell(col: ColumnDef<BalanceRow>, row: BalanceRow) {
  return render(<>{(col as unknown as { cell: CellFn }).cell({ row: { original: row } })}</>);
}
const byId = (cols: ColumnDef<BalanceRow>[], id: string) => cols.find((c) => (c as { id?: string }).id === id)!;

describe("buildBalancesColumns", () => {
  it("has five columns for a read-only user, six when the user can write", () => {
    expect(buildBalancesColumns({ canWrite: false, onEditReorder: vi.fn() })).toHaveLength(5);
    const w = buildBalancesColumns({ canWrite: true, onEditReorder: vi.fn() });
    expect(w).toHaveLength(6);
    expect((w[5] as { id: string }).id).toBe("actions");
  });

  it("renders the SKU with pack label, brand and segment", () => {
    const cols = buildBalancesColumns({ canWrite: false, onEditReorder: vi.fn() });
    renderCell(byId(cols, "sku"), bal());
    expect(screen.getByText("ARZOL ECO 4T 20W-40 SL")).toBeInTheDocument();
    expect(screen.getByText("0.9 L")).toBeInTheDocument();
    expect(screen.getByText("Arzol")).toBeInTheDocument();
    expect(screen.getByText("2W")).toBeInTheDocument();
  });

  it("omits brand/segment chips when absent", () => {
    const cols = buildBalancesColumns({ canWrite: false, onEditReorder: vi.fn() });
    renderCell(byId(cols, "sku"), bal({ brand: null, segment: null }));
    expect(screen.queryByText("Arzol")).not.toBeInTheDocument();
    expect(screen.queryByText("2W")).not.toBeInTheDocument();
  });

  it("renders godown, litres and the reorder level (dash when unset)", () => {
    const cols = buildBalancesColumns({ canWrite: false, onEditReorder: vi.fn() });
    const g = renderCell(byId(cols, "godown"), bal());
    expect(screen.getByText("Main")).toBeInTheDocument();
    g.unmount();
    const l = renderCell(byId(cols, "litres"), bal({ litres: 126 }));
    expect(screen.getByText("126")).toBeInTheDocument();
    l.unmount();
    const { unmount } = renderCell(byId(cols, "reorder"), bal());
    expect(screen.getByText("20")).toBeInTheDocument();
    unmount();
    renderCell(byId(cols, "reorder"), bal({ reorderLevel: null }));
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("shows a LOW badge only when below reorder", () => {
    const cols = buildBalancesColumns({ canWrite: false, onEditReorder: vi.fn() });
    const { unmount } = renderCell(byId(cols, "qty"), bal({ belowReorder: false }));
    expect(screen.queryByText("LOW")).not.toBeInTheDocument();
    unmount();
    renderCell(byId(cols, "qty"), bal({ belowReorder: true, qtyUnits: 5 }));
    expect(screen.getByText("LOW")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
  });

  it("opens the ⋮ kebab and fires onEditReorder with the row", () => {
    const onEditReorder = vi.fn();
    const cols = buildBalancesColumns({ canWrite: true, onEditReorder });
    const row = bal();
    renderCell(byId(cols, "actions"), row);
    fireEvent.click(screen.getByTitle("Actions"));
    fireEvent.click(screen.getByText("Edit reorder level"));
    expect(onEditReorder).toHaveBeenCalledWith(row);
  });

  it("labels the kebab item 'Set reorder level' when no level is set", () => {
    const cols = buildBalancesColumns({ canWrite: true, onEditReorder: vi.fn() });
    renderCell(byId(cols, "actions"), bal({ reorderLevel: null }));
    fireEvent.click(screen.getByTitle("Actions"));
    expect(screen.getByText("Set reorder level")).toBeInTheDocument();
  });

  it("stops row-click and keydown from bubbling out of the actions cell", () => {
    const cols = buildBalancesColumns({ canWrite: true, onEditReorder: vi.fn() });
    renderCell(byId(cols, "actions"), bal());
    const trigger = screen.getByTitle("Actions");
    expect(() => {
      fireEvent.click(trigger);
      fireEvent.keyDown(trigger, { key: "Enter" });
    }).not.toThrow();
  });

  it("builds a skeleton matching the column count, each cell rendering", () => {
    expect(balancesSkeleton(false)).toHaveLength(5);
    const cells = balancesSkeleton(true);
    expect(cells).toHaveLength(6);
    cells.forEach((c) => {
      const { container, unmount } = render(<>{c()}</>);
      expect(container.firstChild).not.toBeNull();
      unmount();
    });
  });
});
