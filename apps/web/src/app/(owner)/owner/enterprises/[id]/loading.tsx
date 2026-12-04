import { OwnerShell } from "../../../../../features/cockpit/owner-shell";

/**
 * Context-aware shimmer for the enterprise detail page: it renders the REAL
 * cockpit chrome (shell) plus a back link, a title/status placeholder, the tab
 * bar, and card-shaped blocks — so the page reads as itself loading, not a blank
 * spinner. Shown while the server component fetches the enterprise detail.
 */
export default function Loading() {
  return (
    <OwnerShell active="enterprises">
      <div className="mx-auto w-full max-w-[1080px]">
        <div className="mb-3 h-3.5 w-12 animate-pulse rounded bg-muted" />
        <div className="flex items-center gap-2.5">
          <div className="h-6 w-56 animate-pulse rounded bg-muted" />
          <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
        </div>
        <div className="mt-2 h-3.5 w-40 animate-pulse rounded bg-muted/70" />

        <div className="mb-5 mt-4 flex gap-4 border-b border-border pb-2">
          {["Overview", "Billing & charges", "Users", "Data & offboarding"].map((t) => (
            <div key={t} className="h-4 animate-pulse rounded bg-muted" style={{ width: `${t.length * 7}px` }} />
          ))}
        </div>

        <div className="flex flex-col gap-5">
          {Array.from({ length: 3 }).map((_, s) => (
            <div key={s}>
              <div className="mb-2 h-3 w-28 animate-pulse rounded bg-muted" />
              <div className="grid gap-2 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((__, i) => (
                  <div key={i} className="rounded-[7px] border border-border bg-secondary px-3 py-2">
                    <div className="h-2.5 w-16 animate-pulse rounded bg-muted" />
                    <div className="mt-1.5 h-3.5 w-32 animate-pulse rounded bg-muted/70" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </OwnerShell>
  );
}
