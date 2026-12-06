"use client";

import Link from "next/link";
import { Settings } from "lucide-react";
import { withQueryClient } from "@/components/data-table/query-provider";
import { useBadgeCounts } from "./use-badge-counts";

/**
 * Top-bar Settings button — a gear icon (in the same muted, ghost style as the
 * alerts bell beside it). Carries a small red dot when there is a new
 * owner-uploaded subscription tax invoice the user hasn't seen (the Billing
 * section lives inside Settings, so the dot points the user there). The dot
 * clears once they open Billing — which marks the section seen and fires
 * BADGE_REFRESH, re-pulling these counts (shared hook with the sidebar).
 */
function SettingsButtonInner() {
  const data = useBadgeCounts();
  const hasNew = (data?.subscriptionInvoicesNew ?? 0) > 0;

  return (
    <Link
      href="/settings"
      aria-label={hasNew ? "Settings — new tax invoice" : "Settings"}
      className="relative flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <Settings size={18} />
      {hasNew ? (
        <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-destructive ring-2 ring-white" aria-hidden />
      ) : null}
    </Link>
  );
}

export const SettingsButton = withQueryClient(SettingsButtonInner);
