import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const usePagedTable = vi.fn((_opts: unknown) => ({ table: {}, pageCount: 1, pageSize: 8, showSkeleton: false }));
vi.mock("@/components/data-table/use-paged-table", () => ({ usePagedTable: (opts: unknown) => usePagedTable(opts) }));
vi.mock("@/components/data-table/data-table", () => ({
  DataTable: ({ empty }: { readonly empty: ReactNode }) => <div data-testid="table">{empty}</div>,
}));

interface UrlStub {
  filters: Record<string, string>;
  setFilter: ReturnType<typeof vi.fn>;
  clearFilters: ReturnType<typeof vi.fn>;
  hasFilters: boolean;
  sorting: never[];
  setSorting: ReturnType<typeof vi.fn>;
  pagination: { pageIndex: number; pageSize: number };
  setPagination: ReturnType<typeof vi.fn>;
}
function makeUrl(over: Partial<UrlStub> = {}): UrlStub {
  return {
    filters: { search: "", stock: "" },
    setFilter: vi.fn(),
    clearFilters: vi.fn(),
    hasFilters: false,
    sorting: [],
    setSorting: vi.fn(),
    pagination: { pageIndex: 0, pageSize: 8 },
    setPagination: vi.fn(),
    ...over,
  };
}
let url: UrlStub;
vi.mock("@/components/data-table/use-table-url-state", () => ({ useTableUrlState: () => url }));
vi.mock("@/components/ui/search-select", () => ({
  SearchSelect: <T,>({ items, getKey, getLabel, onSelect }: {
    readonly items: readonly T[];
    readonly getKey: (x: T) => string;
    readonly getLabel: (x: T) => string;
    readonly onSelect: (id: string) => void;
  }) => (
    <div>
      {items.map((it) => (
        <button key={getKey(it)} onClick={() => onSelect(getKey(it))}>{getLabel(it)}</button>
      ))}
    </div>
  ),
}));

import { StockBalancesView } from "./stock-balances-view";

const config = { apiBaseUrl: "", authToken: "" };
function renderView(locationId: string | undefined = "loc-1") {
  const onEditReorder = vi.fn();
  render(
    <StockBalancesView
      actionConfig={config}
      locationId={locationId}
      canWrite
      onEditReorder={onEditReorder}
      renderEmpty={(filtered) => <span data-testid="empty">{String(filtered)}</span>}
    />,
  );
  return { onEditReorder };
}

describe("StockBalancesView", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    url = makeUrl();
    usePagedTable.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("renders the table and passes the empty state (unfiltered)", () => {
    renderView();
    expect(screen.getByTestId("table")).toBeInTheDocument();
    expect(screen.getByTestId("empty")).toHaveTextContent("false");
  });

  it("passes no status filter when the stock dropdown is 'all', and scopes by location", () => {
    renderView();
    expect(usePagedTable).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/stock/balances",
        filters: { search: "", status: "", locationId: "loc-1" },
      }),
    );
  });

  it("sends an empty locationId when no godown is selected", () => {
    render(
      <StockBalancesView
        actionConfig={config}
        canWrite
        onEditReorder={vi.fn()}
        renderEmpty={() => null}
      />,
    );
    expect(usePagedTable).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { search: "", status: "", locationId: "" } }),
    );
  });

  it("maps a chosen stock status into the API `status` filter", () => {
    url = makeUrl({ filters: { search: "", stock: "low" } });
    renderView();
    expect(usePagedTable).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { search: "", status: "low", locationId: "loc-1" } }),
    );
  });

  it("debounces the search box into the URL filter", () => {
    renderView();
    fireEvent.change(screen.getByPlaceholderText("Search a product…"), { target: { value: " fuchs " } });
    expect(url.setFilter).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(300));
    expect(url.setFilter).toHaveBeenCalledWith("search", "fuchs");
  });

  it("does not re-apply the search when it is unchanged after the debounce", () => {
    renderView();
    act(() => void vi.advanceTimersByTime(300));
    expect(url.setFilter).not.toHaveBeenCalled();
  });

  it("applies the stock dropdown instantly ('all' clears the status)", () => {
    renderView();
    fireEvent.click(screen.getByText("Low stock"));
    expect(url.setFilter).toHaveBeenCalledWith("stock", "low");
    fireEvent.click(screen.getByText("All stock"));
    expect(url.setFilter).toHaveBeenCalledWith("stock", "");
  });

  it("shows a Clear button when filters are active and resets them", () => {
    url = makeUrl({ hasFilters: true });
    renderView();
    fireEvent.click(screen.getByText("Clear"));
    expect(url.clearFilters).toHaveBeenCalled();
    expect(screen.getByTestId("empty")).toHaveTextContent("true");
  });

  it("hides the Clear button when there are no filters", () => {
    renderView();
    expect(screen.queryByText("Clear")).not.toBeInTheDocument();
  });
});
