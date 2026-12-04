"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { BADGE_REFRESH_EVENT } from "./badge-refresh";
import { fetchBadgeCounts, invalidateBadgeCounts, type BadgeCountsPayload } from "./badge-fetch";

/**
 * Shared live badge-counts subscription for every chrome island that shows a
 * notification badge (the sidebar items and the settings avatar). Polls the
 * de-duped `/api/badge-counts` fetcher every 60s (and on window focus), and
 * listens for the BADGE_REFRESH window event a mutation elsewhere fires so a
 * close/create/open reflects immediately instead of waiting out the poll.
 *
 * Each caller lives in its own QueryClient (the islands mount independently), so
 * this hook is the single definition of the query + refresh wiring — callers that
 * duplicated it drifted out of sync.
 */
export function useBadgeCounts(): BadgeCountsPayload | undefined {
  const { data, refetch } = useQuery<BadgeCountsPayload>({
    queryKey: ["badge-counts"],
    queryFn: () => fetchBadgeCounts(),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    const onRefresh = () => {
      invalidateBadgeCounts();
      void refetch();
    };
    window.addEventListener(BADGE_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(BADGE_REFRESH_EVENT, onRefresh);
  }, [refetch]);

  return data;
}
