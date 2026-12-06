"use client";

import { useEffect, useState } from "react";
import { usePagedTable } from "@/components/data-table/use-paged-table";
import { useTableUrlState } from "@/components/data-table/use-table-url-state";
import { DataTable } from "@/components/data-table/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type ActionConfig } from "@/lib/api-client";
import { nearExpiryColumns, nearExpirySkeleton } from "./stock-near-expiry-columns";
import type { NearExpiryRow } from "./stock-api";

const FILTER_KEYS = ["search"] as const;
const DEFAULT_SORT: never[] = []; // server-sorted soonest-first; columns aren't sortable
const PAGE_SIZE = 8; // house list page size (apps/web/AGENTS.md)

/**
 * The full Expiring-soon view on the house server-paged DataTable stack. One
 * `GET /stock/near-expiry` call does the product search, godown scope and paging
 * in SQL (soonest-to-expire first). Search + page live in the URL.
 */
export function StockNearExpiryView({
  actionConfig,
  locationId,
}: Readonly<{ actionConfig: ActionConfig; locationId?: string }>) {
  const url = useTableUrlState({ filterKeys: FILTER_KEYS, defaultSort: DEFAULT_SORT, pageSize: PAGE_SIZE });

  const [search, setSearch] = useState(url.filters.search);
  const applied = url.filters.search;
  const setFilter = url.setFilter;
  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() !== applied) setFilter("search", search.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [search, applied, setFilter]);

  const paged = usePagedTable<NearExpiryRow>({
    actionConfig,
    queryKey: "stock-near-expiry-paged",
    path: "/stock/near-expiry",
    rowsKey: "rows",
    columns: nearExpiryColumns,
    initialSort: DEFAULT_SORT,
    pageSize: PAGE_SIZE,
    filters: { search: applied, locationId: locationId ?? "" },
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
        {url.hasFilters && (
          <Button variant="ghost" onClick={clearAll} className="ml-auto h-9">
            Clear
          </Button>
        )}
      </div>

      <DataTable
        table={paged.table}
        columnCount={nearExpiryColumns.length}
        isLoading={paged.showSkeleton}
        skeleton={nearExpirySkeleton}
        pageSize={paged.pageSize}
        pageCount={paged.pageCount}
        empty={<span>No stock with an expiry date recorded yet. Add batch/expiry details when recording stock-in.</span>}
      />
    </div>
  );
}
