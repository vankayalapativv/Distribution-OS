"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { addMonths, addWeeks, format, startOfMonth, startOfWeek, subMonths, subWeeks } from "date-fns";
import { useCan } from "@/features/shell/use-can";
import { apiGet, type ActionConfig } from "@/lib/api-client";
import { useUrlState } from "@/lib/use-url-state";
import type { ExecutiveTargets, TargetPeriod, TargetsResponse } from "./targets-api";
import { currentStartOf, MONDAY, periodLabel } from "./targets-period";

/** All state, derived flags, navigation and the query for the Targets panel. */
export function useTargetsPanel(actionConfig: ActionConfig) {
  const canEditTargets = useCan("action:targets.edit");
  // Period (week/month) + the selected week/month live in the URL so Back/Forward
  // and refresh restore which period you were viewing; `replace` keeps stepping
  // periods out of the Back history. The query keys on them, so it re-fetches on
  // change with no manual effect.
  const url = useUrlState();
  const period = (url.get("period") || "week") as TargetPeriod;
  const startParam = url.get("start");
  const [editing, setEditing] = useState<ExecutiveTargets | null>(null);

  const currentStart = currentStartOf(period);
  const selectedStart = startParam ? new Date(`${startParam}T00:00:00`) : currentStart;
  const startStr = format(selectedStart, "yyyy-MM-dd");
  const setStart = (d: Date) => url.set({ start: format(d, "yyyy-MM-dd") }, "replace");
  const isFuture = selectedStart.getTime() > currentStart.getTime();
  const isPast = selectedStart.getTime() < currentStart.getTime();
  const isCurrent = !isFuture && !isPast;

  const query = useQuery({
    queryKey: ["se-targets", period, startStr],
    queryFn: () => apiGet<TargetsResponse>(actionConfig, `/targets?periodType=${period}&periodStart=${startStr}`),
    refetchInterval: 120_000,
  });
  const executives = query.data?.executives ?? [];

  const changePeriod = (p: TargetPeriod) => url.set({ period: p === "week" ? null : p, start: null }, "replace");
  const shift = (d: Date, dir: -1 | 1): Date => {
    if (period === "week") return dir > 0 ? addWeeks(d, 1) : subWeeks(d, 1);
    return dir > 0 ? addMonths(d, 1) : subMonths(d, 1);
  };
  const step = (dir: -1 | 1) => setStart(shift(selectedStart, dir));
  const jumpTo = (date: Date) => setStart(period === "week" ? startOfWeek(date, MONDAY) : startOfMonth(date));

  return {
    period, selectedStart, editing, setEditing, currentStart, startStr, isFuture, isPast, isCurrent,
    // Editable only for a non-past period AND when the role holds targets.edit.
    canEdit: !isPast && canEditTargets, label: periodLabel(period, selectedStart), query, executives,
    changePeriod, step, jumpTo, goToCurrent: () => url.set({ start: null }, "replace"),
  };
}

export type TargetsPanelState = ReturnType<typeof useTargetsPanel>;
