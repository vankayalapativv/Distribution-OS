"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { usePagedTable } from "@/components/data-table/use-paged-table";
import { useTableUrlState } from "@/components/data-table/use-table-url-state";
import { DataTable } from "@/components/data-table/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchSelect } from "@/components/ui/search-select";
import { type ActionConfig } from "@/lib/api-client";
import { buildBalancesColumns, balancesSkeleton } from "./stock-balances-columns";
import type { BalanceRow, StockStatus } from "./stock-api";

// Module-level so useTableUrlState's reference stays stable. `search` feeds the
// API `search`; `stock` is the four-way availability dropdown (mapped to `status`).
const FILTER_KEYS = ["search", "stock"] as const;
const DEFAULT_SORT: never[] = []; // no server sort — columns aren't sortable
const PAGE_SIZE = 8; // house list page size (apps/web/AGENTS.md)

const STOCK_OPTIONS: { id: StockStatus; name: string }[] = [
  { id: "all", name: "All stock" },
  { id: "in_stock", name: "In stock" },
  { id: "low", name: "Low stock" },
  { id: "out", name: "Out of stock" },
];

/**
 * The full On-hand (balances) view on the house server-paged DataTable stack.
 * One `GET /stock/balances` call does search, the four-way stock filter, the
 * godown scope and paging in SQL. Filters + page live in the URL (shareable,
 * Back/Forward-safe). The reorder-level edit opens via the row ⋮ kebab, bubbled
 * up through `onEditReorder` to the parent's dialog.
 */
export function StockBalancesView({
  actionConfig,
  locationId,
  canWrite,
  onEditReorder,
  renderEmpty,
}: Readonly<{
  actionConfig: ActionConfig;
  locationId?: string;
  canWrite: boolean;
  onEditReorder: (r: BalanceRow) => void;
  /** Parent-supplied empty state (knows about stock-in / opening actions). */
  renderEmpty: (filtered: boolean) => ReactNode;
}>) {
  const url = useTableUrlState({ filterKeys: FILTER_KEYS, defaultSort: DEFAULT_SORT, pageSize: PAGE_SIZE });

  // Debounce the free-text box into the URL (the dropdown applies instantly).
  const [search, setSearch] = useState(url.filters.search);
  const applied = url.filters.search;
  const setFilter = url.setFilter;
  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() !== applied) setFilter("search", search.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [search, applied, setFilter]);

  const stock = (url.filters.stock || "all") as StockStatus;
  const columns = useMemo(() => buildBalancesColumns({ canWrite, onEditReorder }), [canWrite, onEditReorder]);
  const skeleton = useMemo(() => balancesSkeleton(canWrite), [canWrite]);

  const paged = usePagedTable<BalanceRow>({
    actionConfig,
    queryKey: "stock-balances-paged",
    path: "/stock/balances",
    rowsKey: "rows",
    columns,
    initialSort: DEFAULT_SORT,
    pageSize: PAGE_SIZE,
    // `status` is the API param; "all" means no filter. `locationId` scopes to the
    // header-selected godown (part of the key so it refetches on godown change).
    filters: { search: applied, status: stock === "all" ? "" : stock, locationId: locationId ?? "" },
    sorting: url.sorting,
    onSortingChange: url.setSorting,
    pagination: url.pagination,
    onPaginationChange: url.setPagination,
  });

  const clearAll = () => {
    setSearch("");
    url.clearFilters();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-[320px] max-w-full">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search a product…"
            className="h-9 bg-white"
          />
        </div>
        <div className="w-[180px] ml-auto">
          <SearchSelect
            items={STOCK_OPTIONS}
            valueKey={stock}
            getKey={(x) => x.id}
            getLabel={(x) => x.name}
            onSelect={(id) => url.setFilter("stock", id === "all" ? "" : id)}
            placeholder="All stock"
            searchPlaceholder="Filter…"
            emptyText="No options"
            contentClassName="w-[200px] p-0"
          />
        </div>
        {url.hasFilters && (
          <Button variant="ghost" onClick={clearAll} className="h-9">
            Clear
          </Button>
        )}
      </div>

      <DataTable
        table={paged.table}
        columnCount={columns.length}
        isLoading={paged.showSkeleton}
        skeleton={skeleton}
        pageSize={paged.pageSize}
        pageCount={paged.pageCount}
        empty={renderEmpty(url.hasFilters)}
      />
    </div>
  );
}
