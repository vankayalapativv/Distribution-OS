import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { MoreVertical, Pencil } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SkeletonCell } from "@/components/data-table/data-table";
import { litres } from "@/lib/format";
import { packLabel } from "./stock-api";
import type { BalanceRow } from "./stock-api";

const itemClass =
  "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-accent disabled:pointer-events-none disabled:opacity-40";

/** Single ⋮ kebab per on-hand row → "Set reorder level". Matches the order /
 *  product / invoice row menus; stops row-click propagation. */
function BalanceRowActions({ row, onEditReorder }: Readonly<{ row: BalanceRow; onEditReorder: (r: BalanceRow) => void }>) {
  const [open, setOpen] = useState(false);
  return (
    <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          title="Actions"
          aria-label={`${row.productName} actions`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <MoreVertical className="size-4" />
        </PopoverTrigger>
        <PopoverContent align="end" side="bottom" className="w-48 gap-0.5 p-1.5">
          <button
            type="button"
            className={`${itemClass} text-foreground`}
            onClick={() => { setOpen(false); onEditReorder(row); }}
          >
            <Pencil className="size-4" /> {row.reorderLevel == null ? "Set reorder level" : "Edit reorder level"}
          </button>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** Columns for the server-paged On-hand table — SKU · Godown · Qty · Litres ·
 *  Reorder (+ a ⋮ actions kebab when the user can write). Mirrors the old
 *  hand-rolled balances table; nothing is server-sortable, so no sort arrows. */
export function buildBalancesColumns(
  opts: Readonly<{ canWrite: boolean; onEditReorder: (r: BalanceRow) => void }>,
): ColumnDef<BalanceRow>[] {
  const cols: ColumnDef<BalanceRow>[] = [
    {
      id: "sku",
      header: "SKU",
      enableSorting: false,
      meta: { className: "w-[34%]" },
      cell: ({ row }) => {
        const r = row.original;
        return (
          <div>
            <div className="font-medium text-foreground">{r.productName}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>{packLabel(r.packSizeLitres, r.unit)}</span>
              {r.brand && <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-muted-foreground">{r.brand}</span>}
              {r.segment && <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-muted-foreground">{r.segment}</span>}
            </div>
          </div>
        );
      },
    },
    {
      id: "godown",
      header: "Godown",
      enableSorting: false,
      meta: { className: "w-[20%]" },
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <span className="size-1.5 rounded-full bg-muted-foreground/40" />
          {row.original.locationName}
        </span>
      ),
    },
    {
      id: "qty",
      header: "Qty",
      enableSorting: false,
      meta: { className: "w-[16%] text-right" },
      cell: ({ row }) => {
        const r = row.original;
        return (
          <span className="font-mono">
            <span className={r.belowReorder ? "font-bold text-amber-700" : "text-foreground"}>{r.qtyUnits}</span>
            {r.belowReorder && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">LOW</span>}
          </span>
        );
      },
    },
    {
      id: "litres",
      header: "Litres",
      enableSorting: false,
      meta: { className: "w-[14%] text-right" },
      cell: ({ row }) => <span className="font-mono text-foreground">{litres(row.original.litres)}</span>,
    },
    {
      id: "reorder",
      header: "Reorder",
      enableSorting: false,
      meta: { className: "w-[10%] text-right" },
      cell: ({ row }) => <span className="font-mono text-muted-foreground">{row.original.reorderLevel ?? "—"}</span>,
    },
  ];
  if (opts.canWrite) {
    cols.push({
      id: "actions",
      header: "",
      enableSorting: false,
      meta: { className: "w-[6%] text-right" },
      cell: ({ row }) => <BalanceRowActions row={row.original} onEditReorder={opts.onEditReorder} />,
    });
  }
  return cols;
}

/** Skeleton cells mirroring the columns (name+meta · godown · qty · litres · reorder [· kebab]). */
export function balancesSkeleton(canWrite: boolean): SkeletonCell[] {
  const cells: SkeletonCell[] = [
    () => (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-24" />
      </div>
    ),
    () => <Skeleton className="h-4 w-28" />,
    () => <Skeleton className="ml-auto h-4 w-10" />,
    () => <Skeleton className="ml-auto h-4 w-12" />,
    () => <Skeleton className="ml-auto h-4 w-8" />,
  ];
  if (canWrite) cells.push(() => <Skeleton className="ml-auto h-8 w-8 rounded-md" />);
  return cells;
}
