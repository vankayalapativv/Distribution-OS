"use client";

import { PageHeader } from "@/components/page-header";
import { DashboardShell } from "@/features/shell/dashboard-shell";
import { useViewerRole } from "@/features/shell/role-context";
import { AlertsStatusFilter } from "@/features/alerts/alerts-status-filter";
import { AlertsSkeleton } from "@/features/alerts/alerts-skeleton";

const noop = () => {};

/**
 * Route-level loading UI for /alerts, shown the instant the bell is clicked (while
 * the server component runs its auth gate). Renders the REAL chrome — the role-aware
 * DashboardShell (role read from RoleContext so no wrong-role sidebar flash), the
 * "Alerts" header and the Open/All/Closed filter — and shimmers the card list,
 * matching the client-fetch loading state in <AlertsList>.
 */
export default function Loading() {
  const role = useViewerRole() ?? "SUPER_ADMIN";
  return (
    <DashboardShell role={role}>
      <PageHeader title="Alerts" subtitle="Loading alerts…" />
      <AlertsStatusFilter value="open" onChange={noop} />
      <AlertsSkeleton />
    </DashboardShell>
  );
}
