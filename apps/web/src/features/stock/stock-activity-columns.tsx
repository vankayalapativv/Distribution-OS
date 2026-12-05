import type { ColumnDef } from "@tanstack/react-table";
import { Skeleton } from "@/components/ui/skeleton";
import type { SkeletonCell } from "@/components/data-table/data-table";
import { formatDate, rupees } from "@/lib/format";
import { ACT_META } from "./activity-shared";
import type { StockActivityRow } from "./stock-api";

/** Columns for the server-paged Activity table — Type (pill) · Party · Doc ·
 *  Location · Value · Date. Mirrors the old hand-rolled activity table; only
 *  Date and Value are sortable (their `id` must match the server sort whitelist). */
export const stockActivityColumns: ColumnDef<StockActivityRow>[] = [
  {
    id: "type",
    header: "Type",
    enableSorting: false,
    meta: { className: "w-[10%]" },
    cell: ({ row }) => {
      const m = ACT_META[row.original.kind];
      return <span className={`inline-flex items-center rounded-md px-2 py-1 text-[11px] font-bold ${m.cls}`}>{m.label}</span>;
    },
  },
  {
    id: "party",
    header: "Party",
    enableSorting: false,
    meta: { className: "w-[24%]" },
    cell: ({ row }) => <span className="truncate font-medium text-foreground">{row.original.party || "—"}</span>,
  },
  {
    id: "doc",
    header: "Doc",
    enableSorting: false,
    meta: { className: "w-[18%]" },
    cell: ({ row }) => <span className="truncate font-mono text-xs text-muted-foreground">{row.original.docNumber}</span>,
  },
  {
    id: "location",
    header: "Location",
    enableSorting: false,
    meta: { className: "w-[18%]" },
    cell: ({ row }) => <span className="truncate text-muted-foreground">{row.original.locationName || "—"}</span>,
  },
  {
    id: "value",
    header: "Value",
    meta: { className: "w-[16%] text-right" },
    cell: ({ row }) =>
      row.original.value != null ? (
        <span className="font-mono text-base font-extrabold tabular-nums text-foreground">{rupees(row.original.value)}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "date",
    header: "Date",
    meta: { className: "w-[14%] text-right" },
    cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(row.original.date)}</span>,
  },
];

/** Skeleton cells mirroring the columns above (pill · name · code · location · value · date). */
export const stockActivitySkeleton: SkeletonCell[] = [
  () => <Skeleton className="h-6 w-16 rounded-md" />,
  () => <Skeleton className="h-4 w-36" />,
  () => <Skeleton className="h-3 w-20" />,
  () => <Skeleton className="h-4 w-20" />,
  () => <Skeleton className="ml-auto h-4 w-16" />,
  () => <Skeleton className="ml-auto h-4 w-20" />,
];
