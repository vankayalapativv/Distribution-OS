import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { TargetsResponse } from "./targets-api";

const apiGet = vi.fn();
vi.mock("@/lib/api-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-client")>("@/lib/api-client");
  return { ...actual, apiGet: (...a: unknown[]) => apiGet(...a) };
});
vi.mock("@/features/shell/use-can", () => ({ useCan: () => true }));
// Stateful useUrlState stand-in: period/start now live in the URL — back it with
// real state so the panel's navigation (changePeriod/step/jumpTo) still works.
vi.mock("@/lib/use-url-state", async () => {
  const { useState } = await import("react");
  return {
    useUrlState: () => {
      const [params, setParams] = useState<Record<string, string>>({});
      return {
        get: (k: string) => params[k] ?? "",
        set: (patch: Record<string, string | null | undefined>) =>
          setParams((p) => {
            const n = { ...p };
            for (const [k, v] of Object.entries(patch)) { if (v) n[k] = v; else delete n[k]; }
            return n;
          }),
      };
    },
  };
});

import { useTargetsPanel } from "./use-targets-panel";

const data: TargetsResponse = {
  period: { periodType: "week", periodStart: "x", isCurrent: true, isFuture: false, canEdit: true },
  executives: [
    { userId: "u1", name: "Asha", perf: { periodStart: "x", oilActual: [], oilTarget: [{ segment: "Car", litres: 5 }], oilTargetInherited: false }, currentTarget: null },
  ],
};
const config = { apiBaseUrl: "", authToken: "" };
function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}
const setup = () => renderHook(() => useTargetsPanel(config), { wrapper });

beforeEach(() => { vi.clearAllMocks(); apiGet.mockResolvedValue(data); });
afterEach(() => vi.restoreAllMocks());

describe("useTargetsPanel", () => {
  it("loads the current week and flags it current + editable", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.executives).toHaveLength(1));
    expect(apiGet).toHaveBeenCalledWith(config, expect.stringContaining("/targets?periodType=week"));
    expect(result.current.isCurrent).toBe(true);
    expect(result.current.canEdit).toBe(true);
  });

  it("stepping back makes the period past + read-only; changePeriod resets to current", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.executives).toHaveLength(1));
    act(() => result.current.step(-1));
    await waitFor(() => expect(result.current.isPast).toBe(true));
    expect(result.current.canEdit).toBe(false);
    act(() => result.current.changePeriod("month"));
    expect(result.current.period).toBe("month");
    expect(result.current.isCurrent).toBe(true);
  });

  it("stepping forward makes it future; goToCurrent returns to now", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.executives).toHaveLength(1));
    act(() => result.current.step(1));
    await waitFor(() => expect(result.current.isFuture).toBe(true));
    act(() => result.current.goToCurrent());
    expect(result.current.isCurrent).toBe(true);
  });

  it("jumpTo moves to the period containing a chosen date", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.executives).toHaveLength(1));
    act(() => result.current.jumpTo(new Date(2026, 0, 15)));
    expect(result.current.startStr.startsWith("2026-01")).toBe(true);
  });
});
