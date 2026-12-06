import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
const apiGet = vi.fn();
vi.mock("@/lib/api-client", () => ({
  apiRequest: (...a: unknown[]) => apiRequest(...a),
  apiGet: (...a: unknown[]) => apiGet(...a),
}));
const refreshBadges = vi.fn();
vi.mock("@/features/shell/badge-refresh", () => ({ refreshBadges: () => refreshBadges() }));

// Controllable URL mock.
let sp = new URLSearchParams();
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useSearchParams: () => sp,
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => "/alerts",
}));

import { useAlerts } from "./use-alerts";
import type { Alert } from "./alerts-api";

const alert = (over: Partial<Alert> = {}): Alert =>
  ({ id: "a1", alertDate: "2026-09-14", alertType: "CREDIT_OVERDUE", severity: "high", customerId: null,
     customerName: null, executiveId: null, executiveName: null, alertMessage: "msg", recommendedAction: null,
     status: "open", closedAt: null, createdAt: "2026-09-14T00:00:00Z", ...over } as Alert);
const seed = [alert({ id: "a1", status: "open" }), alert({ id: "a2", status: "closed" })];
const config = { apiBaseUrl: "", authToken: "" };

// Each hook render gets its own QueryClient (retry off, so a rejected fetch
// settles immediately) wrapping the hook so useQuery/useQueryClient work.
function wrap() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => { sp = new URLSearchParams(); replace.mockClear(); apiGet.mockResolvedValue(seed); });
afterEach(() => { apiRequest.mockReset(); refreshBadges.mockReset(); apiGet.mockReset(); });

describe("useAlerts", () => {
  it("defaults to the open filter and counts open alerts", async () => {
    const { result } = renderHook(() => useAlerts(config), { wrapper: wrap() });
    await waitFor(() => expect(result.current.alerts).toHaveLength(2));
    expect(result.current.statusFilter).toBe("open");
    expect(result.current.filtered.map((a) => a.id)).toEqual(["a1"]);
    expect(result.current.openCount).toBe(1);
  });

  it("derives the filter from the URL (?status=all / ?status=closed)", async () => {
    sp = new URLSearchParams("status=all");
    const { result: all } = renderHook(() => useAlerts(config), { wrapper: wrap() });
    await waitFor(() => expect(all.current.alerts).toHaveLength(2));
    expect(all.current.statusFilter).toBe("all");
    expect(all.current.filtered).toHaveLength(2);
    sp = new URLSearchParams("status=closed");
    const { result: closed } = renderHook(() => useAlerts(config), { wrapper: wrap() });
    await waitFor(() => expect(closed.current.alerts).toHaveLength(2));
    expect(closed.current.filtered.map((a) => a.id)).toEqual(["a2"]);
  });

  it("setStatusFilter writes the status to the URL shallowly (open = clean URL)", () => {
    // The status toggle is a SHALLOW write (native History API, not the Next router)
    // so it doesn't re-run the server page / flash alerts/loading.tsx.
    const replaceState = vi.spyOn(window.history, "replaceState");
    const { result } = renderHook(() => useAlerts(config), { wrapper: wrap() });
    act(() => result.current.setStatusFilter("closed"));
    expect(replaceState).toHaveBeenCalledWith(null, "", "/alerts?status=closed");
    act(() => result.current.setStatusFilter("open"));
    expect(replaceState).toHaveBeenCalledWith(null, "", "/alerts");
    expect(replace).not.toHaveBeenCalled();
    replaceState.mockRestore();
  });

  it("closes an alert: replaces it in the cache, refreshes badges, clears closingId", async () => {
    apiRequest.mockResolvedValueOnce(alert({ id: "a1", status: "closed" }));
    const { result } = renderHook(() => useAlerts(config), { wrapper: wrap() });
    await waitFor(() => expect(result.current.alerts).toHaveLength(2));
    await act(async () => result.current.handleClose("a1"));
    await waitFor(() => expect(result.current.openCount).toBe(0));
    expect(apiRequest).toHaveBeenCalledWith(config, "POST", "/alerts/a1/close");
    expect(refreshBadges).toHaveBeenCalled();
    expect(result.current.closingId).toBeNull();
  });

  it("keeps the alert open and stays silent when closing fails", async () => {
    apiRequest.mockRejectedValueOnce(new Error("boom"));
    const { result } = renderHook(() => useAlerts(config), { wrapper: wrap() });
    await waitFor(() => expect(result.current.alerts).toHaveLength(2));
    await act(async () => result.current.handleClose("a1"));
    await waitFor(() => expect(result.current.closingId).toBeNull());
    expect(result.current.openCount).toBe(1); // unchanged
    expect(refreshBadges).not.toHaveBeenCalled();
  });
});
