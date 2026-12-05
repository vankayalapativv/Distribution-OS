"use client";

import { useEffect, useState } from "react";
import { usePagedTable } from "@/components/data-table/use-paged-table";
import { useTableUrlState } from "@/components/data-table/use-table-url-state";
import { DataTable } from "@/components/data-table/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchSelect } from "@/components/ui/search-select";
import { CustomerSearchSelect } from "@/features/customers/customer-search-select";
import { type ActionConfig } from "@/lib/api-client";
import { ACT_META, activityRef, type ActivityKind, type ActivityRef } from "./activity-shared";
import { stockActivityColumns, stockActivitySkeleton } from "./stock-activity-columns";
import type { StockActivityRow } from "./stock-api";

// Module-level constants so useTableUrlState's reference stays stable. The filter
// KEYS are also the API param names (`/stock/activity?search=&type=&customerId=`).
const FILTER_KEYS = ["search", "type", "customerId"] as const;
const DEFAULT_SORT = [{ id: "date", desc: true }];

// Type dropdown: "All" + the seven kinds, labelled from the shared pill meta.
const TYPE_KINDS: ActivityKind[] = ["sale", "return", "reversal", "grn", "opening", "adjustment", "transfer"];
const TYPE_OPTIONS = [
  { id: "", name: "All types" },
  ...TYPE_KINDS.map((k) => ({ id: k, name: ACT_META[k].label })),
];

/**
 * The full Stock → Activity view on the house server-paged DataTable stack. One
 * `GET /stock/activity` call does search (party / doc / SKU), the 7-kind Type
 * filter, the customer/party filter, sort and paging in SQL. Filters + sort +
 * page live in the URL (shareable, refresh- and Back/Forward-safe). A row click
 * opens the same document drawers as before via `activityRef` → `onDetail`.
 */
export function StockActivityView({
  actionConfig,
  onDetail,
}: Readonly<{ actionConfig: ActionConfig; onDetail: (ref: ActivityRef) => void }>) {
  const url = useTableUrlState({ filterKeys: FILTER_KEYS, defaultSort: DEFAULT_SORT });

  // Debounce the free-text box into the URL (every other filter applies instantly).
  const [search, setSearch] = useState(url.filters.search);
  const applied = url.filters.search;
  const setFilter = url.setFilter;
  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() !== applied) setFilter("search", search.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [search, applied, setFilter]);

  const paged = usePagedTable<StockActivityRow>({
    actionConfig,
    queryKey: "stock-activity",
    path: "/stock/activity",
    rowsKey: "rows",
    columns: stockActivityColumns,
    initialSort: DEFAULT_SORT,
    filters: url.filters,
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
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[180px] flex-1">
          <Label className="mb-1.5 block text-xs text-muted-foreground">Search</Label>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Party, document or product…"
            className="h-9 bg-white"
          />
        </div>
        <div className="w-[170px]">
          <Label className="mb-1.5 block text-xs text-muted-foreground">Type</Label>
          <SearchSelect
            items={TYPE_OPTIONS}
            valueKey={url.filters.type}
            getKey={(x) => x.id}
            getLabel={(x) => x.name}
            onSelect={(id) => url.setFilter("type", id)}
            placeholder="All types"
            searchPlaceholder="Filter type…"
            emptyText="No types"
            contentClassName="w-[200px] p-0"
          />
        </div>
        <div className="w-[240px]">
          <Label className="mb-1.5 block text-xs text-muted-foreground">Customer</Label>
          <CustomerSearchSelect
            actionConfig={actionConfig}
            valueKey={url.filters.customerId}
            onSelect={(id) => url.setFilter("customerId", id)}
            placeholder="All customers"
            contentClassName="w-[320px] p-0"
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
        columnCount={stockActivityColumns.length}
        isLoading={paged.showSkeleton}
        skeleton={stockActivitySkeleton}
        pageSize={paged.pageSize}
        pageCount={paged.pageCount}
        tableClassName="table-fixed"
        onRowClick={(row) => onDetail(activityRef(row))}
        empty={<span>No stock documents match. Record a stock-in, transfer or adjustment — or clear the filters.</span>}
      />
    </div>
  );
}
