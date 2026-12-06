"use client";

import { Search } from "lucide-react";
import { DashboardShell } from "@/features/shell/dashboard-shell";
import { useViewerRole } from "@/features/shell/role-context";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading UI for /settings, shown the instant the gear is clicked
 * (while the server component fetches the profile + billing). Renders the REAL
 * two-pane chrome inside the role-aware DashboardShell (role from RoleContext so
 * no wrong-role sidebar flash); the nav rows and the active panel shimmer.
 */
export default function Loading() {
  const role = useViewerRole() ?? "SUPER_ADMIN";
  return (
    <DashboardShell
      role={role}
      contentClassName="flex min-h-0 flex-1 flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm sm:flex-row">
        {/* Left rail */}
        <aside className="flex shrink-0 flex-col gap-1 border-b border-border bg-muted/40 p-3 sm:w-60 sm:border-b-0 sm:border-r sm:p-4">
          <div className="mb-2 flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-muted-foreground">
            <Search size={15} className="shrink-0" />
            <span className="text-sm text-muted-foreground">Search settings</span>
          </div>
          <p className="px-2 pb-1 pt-1 text-[11px] font-semibold tracking-wider text-muted-foreground">SETTINGS</p>
          <nav className="flex gap-1 overflow-x-auto sm:flex-col sm:overflow-visible">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-2.5 px-3 py-2">
                <Skeleton className="h-4 w-4 rounded" />
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </nav>
        </aside>

        {/* Right panel */}
        <section className="min-w-0 flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="mt-2 h-4 w-64" />
          <div className="mt-6 flex max-w-lg flex-col gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-9 w-full rounded-md" />
              </div>
            ))}
            <Skeleton className="h-9 w-28 rounded-md" />
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
