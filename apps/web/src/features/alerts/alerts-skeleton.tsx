import { Skeleton } from "@/components/ui/skeleton";

/**
 * Shimmer placeholder for the alerts list — a stack of cards whose shapes mirror
 * an <AlertCard> (severity pill + type/date row, message line, meta row). Used
 * both as the client-fetch loading state in <AlertsList> and as the route-level
 * loading.tsx fallback, so the two read as the same list loading.
 */
export function AlertsSkeleton({ count = 5 }: { readonly count?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-lg border bg-white p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-16 rounded-full" />
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="h-8 w-16 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}
