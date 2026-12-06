import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OrdersFulfillmentSummarySkeleton } from "./orders-fulfillment-summary-skeleton";
import { GROUPS } from "./order-fulfillment-summary-groups";

describe("OrdersFulfillmentSummarySkeleton", () => {
  it("mirrors the real scaffold: a label + one tile per stage in every group", () => {
    const { container } = render(<OrdersFulfillmentSummarySkeleton />);
    const tileCount = GROUPS.reduce((n, g) => n + g.stages.length, 0);
    // Each group → 1 label shimmer; each card → 2 inner shimmers (label + number).
    const expected = GROUPS.length + tileCount * 2;
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(expected);
  });

  it("is decorative (aria-hidden, no readable counts)", () => {
    const { container } = render(<OrdersFulfillmentSummarySkeleton />);
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
    expect(container.textContent).toBe("");
  });
});
