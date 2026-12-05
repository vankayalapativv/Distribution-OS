import { describe, expect, it, vi } from "vitest";

const apiFetch = vi.fn();
vi.mock("../api", () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import {
  anchorLabel,
  fetchPromiseTrail,
  formatAmount,
  formatMode,
  formatTrailDate,
  isEmptyTrail,
  visitLabel,
} from "./promise-trail";

describe("promise-trail helpers", () => {
  it("formatTrailDate formats a ymd, optionally with year, and guards blanks", () => {
    expect(formatTrailDate("2026-12-05")).toBe("5 Dec");
    expect(formatTrailDate("2026-12-05", true)).toBe("5 Dec 2026");
    expect(formatTrailDate(null)).toBe("—");
    expect(formatTrailDate("not-a-date")).toBe("—");
  });

  it("visitLabel prefers the note, then the order code, then a dash", () => {
    expect(
      visitLabel({ id: "v", visitDate: null, note: "Thursday payment sir", orderCode: "ORD-1" }),
    ).toBe("Thursday payment sir");
    expect(visitLabel({ id: "v", visitDate: null, note: null, orderCode: "ORD-1" })).toBe("ORD-1");
    expect(visitLabel({ id: "v", visitDate: null, note: null, orderCode: null })).toBe("—");
  });

  it("isEmptyTrail is true only when never paid and no visits", () => {
    expect(isEmptyTrail(null)).toBe(true);
    expect(isEmptyTrail(undefined)).toBe(true);
    expect(isEmptyTrail({ anchor: null, visits: [] })).toBe(true);
    expect(isEmptyTrail({ anchor: { amount: 500, mode: "cash", date: "2026-11-01" }, visits: [] })).toBe(false);
    expect(
      isEmptyTrail({ anchor: null, visits: [{ id: "v", visitDate: null, note: "x", orderCode: null }] }),
    ).toBe(false);
  });

  it("formatAmount renders rupees with Indian grouping", () => {
    expect(formatAmount(5000)).toBe("₹5,000");
    expect(formatAmount(1200.5)).toBe("₹1,201");
    expect(formatAmount(0)).toBe("₹0");
  });

  it("formatMode title-cases the mode and specials-cases UPI", () => {
    expect(formatMode("cash")).toBe("Cash");
    expect(formatMode("CHEQUE")).toBe("Cheque");
    expect(formatMode("upi")).toBe("UPI");
    expect(formatMode("")).toBe("");
  });

  it("anchorLabel composes amount, mode and date, dropping a blank mode", () => {
    expect(anchorLabel({ amount: 5000, mode: "cash", date: "2026-11-14" })).toBe(
      "Last payment · ₹5,000 · Cash · 14 Nov 2026",
    );
    expect(anchorLabel({ amount: 500, mode: "", date: "2026-11-14" })).toBe(
      "Last payment · ₹500 · 14 Nov 2026",
    );
  });

  it("fetchPromiseTrail calls the scoped endpoint with the token", () => {
    apiFetch.mockResolvedValue({ anchor: null, visits: [] });
    void fetchPromiseTrail("c1", "tok");
    expect(apiFetch).toHaveBeenCalledWith("/customers/c1/promise-trail", { token: "tok" });
  });
});
