import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CockpitCharges } from "./cockpit-charges";

const charge = (over = {}) => ({
  id: "c1", periodStart: "2026-12-01", periodEnd: "2026-12-31", seats: 3,
  amountPaisa: 117882, status: "pending", paidAt: null,
  razorpayOrderId: null, razorpayPaymentId: null, hasInvoice: false, ...over,
});

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  // Default: the charges load returns one pending charge with no invoice yet.
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (typeof url === "string" && url.includes("?charges=1")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ data: { charges: [charge()] } }) });
    }
    if (init?.method === "POST") {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: { id: "si1" } }) });
    }
    return Promise.resolve({ ok: false, json: () => Promise.resolve({}) });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.clearAllMocks());

describe("CockpitCharges", () => {
  it("lists charges with an Upload control when no invoice is attached", async () => {
    render(<CockpitCharges enterpriseId="e1" />);
    expect(await screen.findByText("December 2026")).toBeInTheDocument();
    expect(screen.getByText("Upload")).toBeInTheDocument();
    expect(screen.queryByText("View")).not.toBeInTheDocument();
  });

  it("shows View + Replace once an invoice exists", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ data: { charges: [charge({ hasInvoice: true })] } }) }),
    );
    render(<CockpitCharges enterpriseId="e1" />);
    expect(await screen.findByText("Replace")).toBeInTheDocument();
    expect(screen.getByText("View")).toBeInTheDocument();
  });

  it("POSTs the selected PDF to the per-charge invoice route", async () => {
    const { container } = render(<CockpitCharges enterpriseId="e1" />);
    await screen.findByText("December 2026");
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["%PDF-"], "inv.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/platform/e1/charges/c1/invoice",
        expect.objectContaining({ method: "POST" }),
      ),
    );
  });

  it("surfaces the API error message when an upload fails", async () => {
    render(<CockpitCharges enterpriseId="e1" />);
    const monthCell = await screen.findByText("December 2026");
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve({ ok: false, json: () => Promise.resolve({ error: { message: "Only PDFs allowed." } }) }),
    );
    const input = monthCell.closest("table")!.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "x.pdf", { type: "application/pdf" })] } });
    expect(await screen.findByText("Only PDFs allowed.")).toBeInTheDocument();
  });
});
