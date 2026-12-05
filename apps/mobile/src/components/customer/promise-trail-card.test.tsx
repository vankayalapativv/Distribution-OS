import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const useQuery = vi.fn<(...a: unknown[]) => { data: unknown }>();
vi.mock("@tanstack/react-query", () => ({ useQuery: (...a: unknown[]) => useQuery(...a) }));

import { PromiseTrailCard } from "./promise-trail-card";

function setData(data: unknown) {
  useQuery.mockReturnValue({ data });
}

describe("PromiseTrailCard", () => {
  it("shows the shimmer frame while loading", () => {
    useQuery.mockReturnValue({ data: undefined, isLoading: true } as never);
    render(<PromiseTrailCard customerId="c1" token="t" />);
    expect(screen.getByText("Since last payment")).toBeInTheDocument();
    expect(screen.queryByText("No payment recorded yet")).not.toBeInTheDocument();
  });

  it("renders nothing when never paid and no visits", () => {
    setData({ anchor: null, visits: [] });
    const { container } = render(<PromiseTrailCard customerId="c1" token="t" />);
    expect(container.textContent).toBe("");
  });

  it("lists visits since the last payment, with the anchor marker and order-code fallback", () => {
    setData({
      anchor: { amount: 5000, mode: "cash", date: "2026-11-07" },
      visits: [
        { id: "v2", visitDate: "2026-12-05", note: "Thursday payment sir", orderCode: null },
        { id: "v1", visitDate: "2026-11-21", note: null, orderCode: "ORD-5" },
      ],
    });
    render(<PromiseTrailCard customerId="c1" token="t" />);
    expect(screen.getByText("Since last payment")).toBeInTheDocument();
    expect(screen.getByText("Thursday payment sir")).toBeInTheDocument();
    expect(screen.getByText("ORD-5")).toBeInTheDocument();
    expect(screen.getByText(/Last payment · ₹5,000 · Cash · 7 Nov 2026/)).toBeInTheDocument();
  });

  it("shows a 'never paid' footer when there is no anchor", () => {
    setData({
      anchor: null,
      visits: [{ id: "v1", visitDate: "2026-10-29", note: "payment sir", orderCode: null }],
    });
    render(<PromiseTrailCard customerId="c1" token="t" />);
    expect(screen.getByText("No payment recorded yet")).toBeInTheDocument();
  });

  it("collapses to the latest 5 visits behind a See-more toggle", () => {
    const visits = Array.from({ length: 8 }, (_, i) => ({
      id: `v${i}`,
      visitDate: "2026-11-10",
      note: `promise ${i}`,
      orderCode: null,
    }));
    setData({ anchor: null, visits });
    render(<PromiseTrailCard customerId="c1" token="t" />);

    // Only the first 5 show; the rest are hidden behind "See 3 more".
    expect(screen.getByText("promise 0")).toBeInTheDocument();
    expect(screen.getByText("promise 4")).toBeInTheDocument();
    expect(screen.queryByText("promise 5")).not.toBeInTheDocument();
    const toggle = screen.getByText("See 3 more");

    // Expanding reveals all 8 and flips the toggle to "Show less".
    fireEvent.click(toggle);
    expect(screen.getByText("promise 7")).toBeInTheDocument();
    expect(screen.getByText("Show less")).toBeInTheDocument();
  });

  it("shows no See-more toggle when there are 5 or fewer visits", () => {
    const visits = Array.from({ length: 5 }, (_, i) => ({
      id: `v${i}`,
      visitDate: "2026-11-10",
      note: `promise ${i}`,
      orderCode: null,
    }));
    setData({ anchor: null, visits });
    render(<PromiseTrailCard customerId="c1" token="t" />);
    expect(screen.getByText("promise 4")).toBeInTheDocument();
    expect(screen.queryByText(/See .* more/)).not.toBeInTheDocument();
  });

  it("shows an empty-visits note when paid but no visits since", () => {
    setData({ anchor: { amount: 500, mode: "cash", date: "2026-11-07" }, visits: [] });
    render(<PromiseTrailCard customerId="c1" token="t" />);
    expect(screen.getByText("No visits since the last payment.")).toBeInTheDocument();
  });
});
