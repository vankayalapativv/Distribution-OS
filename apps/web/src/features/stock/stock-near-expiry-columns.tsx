import type { ColumnDef } from "@tanstack/react-table";
import { Skeleton } from "@/components/ui/skeleton";
import type { SkeletonCell } from "@/components/data-table/data-table";
import { formatMonthYear } from "@/components/form/month-year-field";
import { packLabel } from "./stock-api";
import type { NearExpiryRow } from "./stock-api";

/** Days-left cell colour (expired red, ≤30 amber). */
function nearExpiryTone(d: number): string {
  if (d < 0) return "text-destructive font-semibold";
  if (d <= 30) return "text-amber-600 font-semibold";
  return "text-foreground";
}

/** Rack · Shelf · Bin detail line under the godown name. */
function locParts(r: NearExpiryRow): string {
  return [r.rackNo && `Rack ${r.rackNo}`, r.shelfNo && `Shelf ${r.shelfNo}`, r.binNo && `Bin ${r.binNo}`].filter(Boolean).join(" · ");
}

/** Columns for the server-paged Expiring-soon table — Product · Batch · Rate ·
 *  Expiry · Days left · On hand · Location · Source. Mirrors the old hand-rolled
 *  near-expiry table; the list is server-sorted soonest-first, so no sort arrows. */
export const nearExpiryColumns: ColumnDef<NearExpiryRow>[] = [
  {
    id: "product",
    header: "Product",
    enableSorting: false,
    meta: { className: "w-[24%]" },
    cell: ({ row }) => {
      const r = row.original;
      return (
        <div>
          <div className="font-medium text-foreground">{r.productName}</div>
          <div className="text-xs text-muted-foreground">{packLabel(r.packSizeLitres, r.unit)}{r.brand ? ` · ${r.brand}` : ""}</div>
        </div>
      );
    },
  },
  {
    id: "batch",
    header: "Batch",
    enableSorting: false,
    meta: { className: "w-[12%]" },
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.batchNumber ?? "—"}</span>,
  },
  {
    id: "rate",
    header: "Rate",
    enableSorting: false,
    meta: { className: "w-[10%] text-right" },
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.rate != null ? row.original.rate.toLocaleString("en-IN") : "—"}</span>,
  },
  {
    id: "expiry",
    header: "Expiry",
    enableSorting: false,
    meta: { className: "w-[12%]" },
    cell: ({ row }) => <span>{formatMonthYear(row.original.expiryDate)}</span>,
  },
  {
    id: "days",
    header: "Days left",
    enableSorting: false,
    meta: { className: "w-[10%] text-right" },
    cell: ({ row }) => {
      const d = row.original.daysToExpiry;
      return <span className={`tabular-nums ${nearExpiryTone(d)}`}>{d < 0 ? `expired ${-d}d` : `${d}d`}</span>;
    },
  },
  {
    id: "onHand",
    header: "On hand",
    enableSorting: false,
    meta: { className: "w-[10%] text-right" },
    cell: ({ row }) => <span className="tabular-nums">{row.original.onHandQty.toLocaleString("en-IN")}</span>,
  },
  {
    id: "location",
    header: "Location",
    enableSorting: false,
    meta: { className: "w-[14%]" },
    cell: ({ row }) => {
      const parts = locParts(row.original);
      return (
        <div>
          <div>{row.original.locationName}</div>
          {parts && <div className="text-xs text-muted-foreground">{parts}</div>}
        </div>
      );
    },
  },
  {
    id: "source",
    header: "Source",
    enableSorting: false,
    meta: { className: "w-[8%]" },
    cell: ({ row }) => <span className="text-xs text-muted-foreground">{row.original.grnNumber}</span>,
  },
];

/** Skeleton cells mirroring the columns above. */
export const nearExpirySkeleton: SkeletonCell[] = [
  () => (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-20" />
    </div>
  ),
  () => <Skeleton className="h-3 w-16" />,
  () => <Skeleton className="ml-auto h-3 w-12" />,
  () => <Skeleton className="h-4 w-20" />,
  () => <Skeleton className="ml-auto h-4 w-10" />,
  () => <Skeleton className="ml-auto h-4 w-12" />,
  () => (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-3 w-16" />
    </div>
  ),
  () => <Skeleton className="h-3 w-20" />,
];
