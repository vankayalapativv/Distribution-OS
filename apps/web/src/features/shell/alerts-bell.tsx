"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { withQueryClient } from "@/components/data-table/query-provider";
import type { DashboardRole } from "./dashboard-nav";
import { useServerPermissions } from "./permissions-context";
import { useBadgeCounts } from "./use-badge-counts";

/**
 * Top-bar bell → Alerts, with a live open-alert count badge (red pill at the
 * top-right; exact up to 9 then "9+", hidden at 0). Replaces the old sidebar
 * Alerts row — a client island like <SettingsButton>.
 *
 * Visibility is driven by the configurable `section:alerts` permission — the same
 * gate as the /alerts page: SUPER_ADMIN always; MANAGER/ACCOUNTANT only when the
 * section is granted. Read from the server-provided permissions context (the same
 * flash-free source <useCan> uses, refreshed per navigation by the root layout) —
 * NOT a second /api/my-permissions fetch, which the sidebar already makes. The
 * count is `alertsOpen` from the shared /api/badge-counts feed (polled every 60s,
 * on focus, and on BADGE_REFRESH).
 */
function AlertsBellInner({ role }: { readonly role: DashboardRole }) {
  // SUPER_ADMIN always sees alerts; others only when the section is granted.
  // Mirror the canonical section gate (canAccessSection: `=== true`, not
  // `!== false`) so the bell never shows a control that /alerts would redirect
  // away from — correct even if the key is ever absent from the perms map.
  const perms = useServerPermissions();
  const canAlerts = role === "SUPER_ADMIN" || perms["section:alerts"] === true;

  const data = useBadgeCounts();
  const count = data?.alertsOpen ?? 0;

  if (!canAlerts) return null;

  return (
    <Link
      href="/alerts"
      aria-label={count > 0 ? `Alerts — ${count} open` : "Alerts"}
      className="relative flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <Bell size={18} />
      {count > 0 ? (
        <span className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold leading-none text-white ring-2 ring-white">
          {count > 9 ? "9+" : count}
        </span>
      ) : null}
    </Link>
  );
}

export const AlertsBell = withQueryClient(AlertsBellInner);
