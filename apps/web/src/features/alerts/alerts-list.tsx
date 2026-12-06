"use client";

import { PageHeader } from "@/components/page-header";
import { withQueryClient } from "@/components/data-table/query-provider";
import { DashboardShell } from "@/features/shell/dashboard-shell";
import { useCan } from "@/features/shell/use-can";
import type { ActionConfig } from "@/lib/api-client";
import { AlertCard } from "./alert-card";
import { AlertsStatusFilter } from "./alerts-status-filter";
import { AlertsEmpty } from "./alerts-empty";
import { AlertsSkeleton } from "./alerts-skeleton";
import { useAlerts } from "./use-alerts";

export type AlertsRole = "SUPER_ADMIN" | "MANAGER";

interface AlertsListProps {
  readonly role: AlertsRole;
  readonly actionConfig: ActionConfig;
}

function AlertsListInner({ role, actionConfig }: AlertsListProps) {
  const a = useAlerts(actionConfig);
  const canClose = useCan("action:alerts.close");
  const loading = a.isLoading && a.alerts.length === 0;

  return (
    // Alerts has no sidebar row (it lives in the top-bar bell) and no breadcrumb
    // trail — the page's own "Alerts" PageHeader title stands in for it.
    <DashboardShell role={role}>
      <PageHeader
        title="Alerts"
        subtitle={
          loading ? (
            "Loading alerts…"
          ) : (
            <>
              {a.alerts.length} alert{a.alerts.length !== 1 ? "s" : ""}
              {a.openCount > 0 && (
                <span className="ml-2 inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-red-600/20">
                  {a.openCount} open
                </span>
              )}
            </>
          )
        }
      />

      <AlertsStatusFilter value={a.statusFilter} onChange={a.setStatusFilter} />

      {loading ? (
        <AlertsSkeleton />
      ) : a.filtered.length === 0 ? (
        <AlertsEmpty statusFilter={a.statusFilter} />
      ) : (
        <div className="flex flex-col gap-3">
          {a.filtered.map((alert) => (
            <AlertCard key={alert.id} alert={alert} closing={a.closingId === alert.id} canClose={canClose} onClose={a.handleClose} />
          ))}
        </div>
      )}
    </DashboardShell>
  );
}

export const AlertsList = withQueryClient(AlertsListInner);
