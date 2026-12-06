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
    filters: { search: "" },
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

import { StockNearExpiryView } from "./stock-near-expiry-view";

const config = { apiBaseUrl: "", authToken: "" };
const renderView = (locationId: string | undefined = "loc-1") =>
  render(<StockNearExpiryView actionConfig={config} locationId={locationId} />);

describe("StockNearExpiryView", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    url = makeUrl();
    usePagedTable.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("renders the table and scopes the query by location", () => {
    renderView();
    expect(screen.getByTestId("table")).toBeInTheDocument();
    expect(usePagedTable).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/stock/near-expiry",
        filters: { search: "", locationId: "loc-1" },
      }),
    );
  });

  it("sends an empty locationId when no godown is selected", () => {
    render(<StockNearExpiryView actionConfig={config} />);
    expect(usePagedTable).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { search: "", locationId: "" } }),
    );
  });

  it("does not re-apply the search when it is unchanged after the debounce", () => {
    renderView();
    act(() => void vi.advanceTimersByTime(300));
    expect(url.setFilter).not.toHaveBeenCalled();
  });

  it("debounces the search box into the URL filter", () => {
    renderView();
    fireEvent.change(screen.getByPlaceholderText("Search a product…"), { target: { value: " 80W-90 " } });
    expect(url.setFilter).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(300));
    expect(url.setFilter).toHaveBeenCalledWith("search", "80W-90");
  });

  it("shows a Clear button only when filters are active and resets them", () => {
    url = makeUrl({ hasFilters: true });
    renderView();
    fireEvent.click(screen.getByText("Clear"));
    expect(url.clearFilters).toHaveBeenCalled();
  });

  it("hides the Clear button when there are no filters", () => {
    renderView();
    expect(screen.queryByText("Clear")).not.toBeInTheDocument();
  });
});
