"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiRequest, type ActionConfig } from "@/lib/api-client";
import { useUrlParam } from "@/lib/use-url-state";
import { refreshBadges } from "@/features/shell/badge-refresh";
import type { Alert } from "./alerts-api";

export type AlertStatusFilter = "open" | "all" | "closed";

const STATUSES: readonly AlertStatusFilter[] = ["open", "all", "closed"];

/** Alerts page state: the alert list (fetched client-side via TanStack Query so
 *  the page server-renders instantly), the status filter (in the URL so
 *  Back/refresh restore it — `open` is the default/clean URL), and the close
 *  action (optimistically updates the cached list + refreshes sidebar badges). */
export function useAlerts(actionConfig: ActionConfig) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["alerts"],
    queryFn: () => apiGet<Alert[]>(actionConfig, "/alerts"),
  });
  const alerts = data ?? [];

  // Shallow URL write: toggling the status must NOT re-run the server page (it would
  // flash alerts/loading.tsx on every click); filtering is done client-side here.
  const [statusParam, setStatusParam] = useUrlParam("status", { defaultValue: "open", history: "shallow" });
  const statusFilter = (STATUSES as string[]).includes(statusParam)
    ? (statusParam as AlertStatusFilter)
    : "open";
  const setStatusFilter = (next: AlertStatusFilter) => setStatusParam(next === "open" ? null : next);
  const [closingId, setClosingId] = useState<string | null>(null);

  const filtered = statusFilter === "all" ? alerts : alerts.filter((a) => a.status === statusFilter);
  const openCount = alerts.filter((a) => a.status === "open").length;

  async function handleClose(id: string) {
    setClosingId(id);
    try {
      const updated = await apiRequest<Alert>(actionConfig, "POST", `/alerts/${id}/close`);
      queryClient.setQueryData<Alert[]>(["alerts"], (prev) =>
        (prev ?? []).map((a) => (a.id === id ? updated : a)),
      );
      refreshBadges();
    } catch {
      // silent — the alert stays open
    } finally {
      setClosingId(null);
    }
  }

  return { alerts, isLoading, statusFilter, setStatusFilter, closingId, filtered, openCount, handleClose };
}
