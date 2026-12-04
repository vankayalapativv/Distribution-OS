/**
 * Shared, de-duplicated fetch for `/api/badge-counts`.
 *
 * Two islands poll these counts — the sidebar badges (every 60s) and the sound
 * notifier (every 20s) — and both fire on page load. Routing every caller through
 * this one function means concurrent calls (notably both firing at mount) share a
 * SINGLE in-flight network request instead of hitting the endpoint twice. There's
 * no caching beyond the in-flight window, so each poll still gets fresh counts.
 */
export interface BadgeCountsPayload {
  tasksActive: number;
  alertsOpen: number;
  ordersNew: number;
  collectionsNew: number;
  visitsNew: number;
  expenditureClaimsPending: number;
  subscriptionInvoicesNew: number;
  latestCollection: { amount: number; customer: string; executive: string | null } | null;
  latestOrder: { value: number; customer: string; executive: string | null } | null;
  latestVisit: { customer: string; executive: string | null } | null;
}

const EMPTY: BadgeCountsPayload = {
  tasksActive: 0,
  alertsOpen: 0,
  ordersNew: 0,
  collectionsNew: 0,
  visitsNew: 0,
  expenditureClaimsPending: 0,
  subscriptionInvoicesNew: 0,
  latestCollection: null,
  latestOrder: null,
  latestVisit: null,
};

let inFlight: Promise<BadgeCountsPayload> | null = null;
let cached: { at: number; value: BadgeCountsPayload } | null = null;

// Short freshness window. The three islands that poll these counts — the sidebar
// badges (60s), the sound notifier (20s) and the Claims button (60s) — each live
// in their own QueryClient, so React Query can't de-dupe across them. A tiny TTL
// here coalesces every caller (including the mount-time flurry that used to
// occasionally fire /api/badge-counts twice) onto a single network hit, while
// staying far below the shortest poll interval (20s) so no consumer ever sees
// stale counts in practice.
const TTL_MS = 10_000;

/**
 * @param opts.fresh  Skip the TTL cache read and force a network poll. The sound
 *   notifier passes this: its whole job is to spot a COUNT rising between polls,
 *   so it must never be served a cached snapshot. Display consumers (sidebar,
 *   Claims button) omit it and share the cached value.
 */
export async function fetchBadgeCounts(opts?: { fresh?: boolean }): Promise<BadgeCountsPayload> {
  if (!opts?.fresh && cached && Date.now() - cached.at < TTL_MS) return cached.value;
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const res = await fetch("/api/badge-counts", { cache: "no-store" });
      if (!res.ok) return EMPTY;
      const value = { ...EMPTY, ...((await res.json()) as Partial<BadgeCountsPayload>) };
      cached = { at: Date.now(), value };
      return value;
    } catch {
      return EMPTY;
    }
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** Drop the cached counts so the next call re-fetches immediately — used by the
 *  BADGE_REFRESH event (a mutation elsewhere) so a close/create reflects at once
 *  instead of waiting out the TTL. */
export function invalidateBadgeCounts(): void {
  cached = null;
}
