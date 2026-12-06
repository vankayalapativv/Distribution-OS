import { Fragment } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { GROUPS } from "./order-fulfillment-summary-groups";

/** Loading shimmer for <OrdersFulfillmentSummary>. Mirrors the real layout —
 *  the same group columns, dividers, label line and per-stage tile silhouette
 *  (min-w-[78px], left-accent card, a short label over a number) — so the panel
 *  keeps its shape and place while the counts load instead of popping in. Tile
 *  counts are derived from GROUPS, so the shimmer tracks the real scaffold. */
export function OrdersFulfillmentSummarySkeleton() {
  return (
    <div className="flex flex-wrap items-stretch gap-x-5 gap-y-4" aria-hidden="true">
      {GROUPS.map((g, i) => (
        <Fragment key={g.title}>
          {i > 0 && <div className="hidden w-px self-stretch bg-border sm:block" />}
          <div>
            <Skeleton className="mb-1.5 h-[11px] w-16" />
            <div className="flex flex-wrap gap-2">
              {g.stages.map((stage) => (
                // The real card silhouette (bordered, left-accent, same size),
                // with the shimmer on its inner content — a label line over the
                // number — so each card reads as a card that is loading.
                <div
                  key={stage.token}
                  className="flex min-w-[78px] flex-col items-start gap-2 rounded-lg border border-l-[3px] border-border bg-card px-3 py-2 shadow-sm"
                >
                  <Skeleton className="h-2.5 w-14" />
                  <Skeleton className={stage.emphasized ? "h-6 w-10" : "h-5 w-8"} />
                </div>
              ))}
            </div>
          </div>
        </Fragment>
      ))}
    </div>
  );
}
