import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = {
  apiGet: vi.fn<(...a: unknown[]) => Promise<{ items: unknown[] }>>(),
  apiRequest: vi.fn<(...a: unknown[]) => Promise<unknown>>(() => Promise.resolve({})),
  apiDownload: vi.fn<(...a: unknown[]) => Promise<Blob>>(() =>
    Promise.resolve(new Blob(["pdf"], { type: "application/pdf" })),
  ),
};
vi.mock("@/lib/api-client", () => ({
  apiGet: (...a: unknown[]) => api.apiGet(...a),
  apiRequest: (...a: unknown[]) => api.apiRequest(...a),
  apiDownload: (...a: unknown[]) => api.apiDownload(...a),
  errorMessage: (e: unknown, fb: string) => (e instanceof Error ? e.message : fb),
}));

const refreshBadges = vi.fn();
vi.mock("@/features/shell/badge-refresh", () => ({ refreshBadges: () => refreshBadges() }));

import { SubscriptionInvoicesList } from "./subscription-invoices-list";

const config = { apiBaseUrl: "", authToken: "" };
let fakeTab: { location: { href: string }; close: () => void };
const invoice = (over = {}) => ({
  id: "si1", totalPaisa: 117882, taxablePaisa: 99900, gstPaisa: 17982,
  uploadedAt: "2026-11-28", periodStart: "2026-11-01", chargeStatus: "paid", ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.apiGet.mockResolvedValue({ items: [invoice()] });
  fakeTab = { location: { href: "" }, close: vi.fn() };
  vi.stubGlobal("open", vi.fn(() => fakeTab));
  vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: vi.fn() });
});
afterEach(() => vi.clearAllMocks());

describe("SubscriptionInvoicesList", () => {
  it("marks the Billing section seen on mount and refreshes badges", async () => {
    render(<SubscriptionInvoicesList actionConfig={config} />);
    await waitFor(() =>
      expect(api.apiRequest).toHaveBeenCalledWith(config, "POST", "/me/section-seen", { section: "billing" }),
    );
    await waitFor(() => expect(refreshBadges).toHaveBeenCalled());
  });

  it("lists the tenant's invoices with month + GST-inclusive total", async () => {
    render(<SubscriptionInvoicesList actionConfig={config} />);
    expect(await screen.findByText("November 2026")).toBeInTheDocument();
    // 117882 paisa → ₹1178.82 → rounded rupees → ₹1,179
    expect(screen.getByText("₹1,179")).toBeInTheDocument();
  });

  it("opens a new tab synchronously, then points it at the authed blob", async () => {
    render(<SubscriptionInvoicesList actionConfig={config} />);
    fireEvent.click(await screen.findByText("View PDF"));
    // The tab is opened immediately (inside the click gesture), not after the fetch.
    expect(window.open).toHaveBeenCalledWith("about:blank", "_blank");
    await waitFor(() =>
      expect(api.apiDownload).toHaveBeenCalledWith(config, "/billing/subscription-invoices/si1/file"),
    );
    await waitFor(() => expect(fakeTab.location.href).toBe("blob:x"));
  });

  it("surfaces an allow-pop-ups message (and never fetches) when the popup is blocked", async () => {
    (window.open as unknown as ReturnType<typeof vi.fn>).mockReturnValue(null);
    render(<SubscriptionInvoicesList actionConfig={config} />);
    fireEvent.click(await screen.findByText("View PDF"));
    expect(await screen.findByText(/allow pop-ups/i)).toBeInTheDocument();
    expect(api.apiDownload).not.toHaveBeenCalled();
  });

  it("shows an empty state when there are no invoices", async () => {
    api.apiGet.mockResolvedValue({ items: [] });
    render(<SubscriptionInvoicesList actionConfig={config} />);
    expect(await screen.findByText("No tax invoices yet.")).toBeInTheDocument();
  });
});
