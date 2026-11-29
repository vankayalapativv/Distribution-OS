import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/api-client", () => ({
  apiRequest: (...a: unknown[]) => apiRequest(...a),
  errorMessage: (e: unknown, fb: string) => (e instanceof Error ? e.message : fb),
}));

import { CustomerStatementLinkMenu } from "./customer-statement-link-menu";

const cfg = { apiBaseUrl: "x", authToken: "t" };
const openMenu = () => fireEvent.click(screen.getByLabelText("More actions"));
const clickCopy = () => fireEvent.click(screen.getByText("Copy ledger link"));
const setClipboard = (writeText: () => Promise<void>) => Object.assign(navigator, { clipboard: { writeText } });
const setExecCommand = (ok: boolean) => Object.assign(document, { execCommand: vi.fn(() => ok) });

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("CustomerStatementLinkMenu", () => {
  it("mints the token, copies the link via the async API, shows Copied ✓, then clears it", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard(writeText);
    apiRequest.mockResolvedValue({ token: "abc" });
    render(<CustomerStatementLinkMenu customerId="c1" actionConfig={cfg} />);
    openMenu();
    await act(async () => { clickCopy(); });
    expect(screen.getByText("Copied ✓")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/statement/abc"));
    // The raw URL is never rendered — it is copied directly, not shown.
    expect(screen.queryByText(/\/statement\/abc/)).not.toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(2500); }); // the copied flag clears
    expect(screen.queryByText("Copied ✓")).not.toBeInTheDocument();
  });

  it("shows a busy indicator while the token is minting", async () => {
    let resolve!: (v: { token: string }) => void;
    apiRequest.mockReturnValue(new Promise((r) => { resolve = r; }));
    setClipboard(vi.fn().mockResolvedValue(undefined));
    render(<CustomerStatementLinkMenu customerId="c1" actionConfig={cfg} />);
    openMenu();
    clickCopy();
    expect(await screen.findByText("…")).toBeInTheDocument(); // busy branch
    await act(async () => { resolve({ token: "x" }); });
  });

  it("falls back to execCommand (no error shown) when the async clipboard is blocked", async () => {
    apiRequest.mockResolvedValue({ token: "abc" });
    setClipboard(vi.fn().mockRejectedValue(new Error("blocked")));
    setExecCommand(true); // legacy copy succeeds
    render(<CustomerStatementLinkMenu customerId="c1" actionConfig={cfg} />);
    openMenu();
    clickCopy();
    await waitFor(() => expect(screen.getByText("Copied ✓")).toBeInTheDocument());
    expect(screen.queryByText(/Couldn't copy/)).not.toBeInTheDocument();
  });

  it("shows an error only when BOTH clipboard methods fail", async () => {
    apiRequest.mockResolvedValue({ token: "abc" });
    setClipboard(vi.fn().mockRejectedValue(new Error("blocked")));
    setExecCommand(false); // legacy copy also fails
    render(<CustomerStatementLinkMenu customerId="c1" actionConfig={cfg} />);
    openMenu();
    clickCopy();
    await waitFor(() => expect(screen.getByText(/Couldn't copy the link/)).toBeInTheDocument());
  });

  it("surfaces an error when minting fails", async () => {
    apiRequest.mockRejectedValue(new Error("boom"));
    render(<CustomerStatementLinkMenu customerId="c1" actionConfig={cfg} />);
    openMenu();
    clickCopy();
    await waitFor(() => expect(screen.getByText("boom")).toBeInTheDocument());
  });

  it("shows Edit + Change Status when editable and fires their handlers", () => {
    const onEdit = vi.fn();
    const onStatus = vi.fn();
    render(
      <CustomerStatementLinkMenu customerId="c1" actionConfig={cfg} canEdit onEdit={onEdit} onStatus={onStatus} />,
    );
    openMenu();
    fireEvent.click(screen.getByText("Edit"));
    expect(onEdit).toHaveBeenCalledTimes(1);
    openMenu(); // selecting closed the menu — re-open for the next item
    fireEvent.click(screen.getByText("Change Status"));
    expect(onStatus).toHaveBeenCalledTimes(1);
  });

  it("hides the edit actions when not editable", () => {
    render(<CustomerStatementLinkMenu customerId="c1" actionConfig={cfg} />);
    openMenu();
    expect(screen.queryByText("Edit")).not.toBeInTheDocument();
    expect(screen.queryByText("Change Status")).not.toBeInTheDocument();
    expect(screen.getByText("Copy ledger link")).toBeInTheDocument();
  });
});
