/**
 * Shared stock-activity primitives used by BOTH the home "Recent activity" card
 * (client merge in stock-journal.tsx) and the full Activity view (server-paged
 * DataTable in stock-activity-view.tsx). Kept in its own module so neither of
 * those imports the other (no cycle).
 */

/** The seven document kinds a stock-activity row can be. */
export type ActivityKind = "grn" | "transfer" | "adjustment" | "opening" | "sale" | "reversal" | "return";

/** Pill label + light/dark classes per kind — the colored tag in the Type column. */
export const ACT_META: Record<ActivityKind, { label: string; cls: string }> = {
  grn: { label: "Stock-in", cls: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  transfer: { label: "Transfer", cls: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  adjustment: { label: "Adjust", cls: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  opening: { label: "Opening", cls: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400" },
  sale: { label: "Sale", cls: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400" },
  reversal: { label: "Reversal", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" },
  return: { label: "Return", cls: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400" },
};

/** What a clicked row opens: a single stock doc / invoice event, or a collapsed group of them. */
export type ActivityRef =
  | { kind: ActivityKind; id: string }
  | { kind: "grn-group"; invoiceNo: string; locationId: string }
  | { kind: "opening-group"; date: string; locationId: string };

/** The minimal row shape `activityRef` needs — satisfied by both the home card's
 *  `ActivityItem` and the server `StockActivityRow`. */
export interface ActivityRefSource {
  kind: ActivityKind;
  refId: string | null;
  groupKind?: "grn-group" | "opening-group" | null;
  groupKey?: string | null;
  locationId?: string | null;
}

/** The detail ref for a row — a grouped row opens the combined view, a plain row its own doc. */
export function activityRef(it: ActivityRefSource): ActivityRef {
  if (it.groupKind === "grn-group") return { kind: "grn-group", invoiceNo: it.groupKey ?? "", locationId: it.locationId ?? "" };
  if (it.groupKind === "opening-group") return { kind: "opening-group", date: it.groupKey ?? "", locationId: it.locationId ?? "" };
  return { kind: it.kind, id: it.refId ?? "" };
}
