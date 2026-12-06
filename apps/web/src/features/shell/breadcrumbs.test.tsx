import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */
// next/link → a plain anchor so hrefs are assertable in jsdom.
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: any) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));
/* eslint-enable @typescript-eslint/no-explicit-any */

import { Breadcrumbs } from "./breadcrumbs";

describe("Breadcrumbs", () => {
  it("renders nothing for an empty trail", () => {
    const { container } = render(<Breadcrumbs crumbs={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders a section label (no link), a nav link, and the current page", () => {
    render(
      <Breadcrumbs
        crumbs={[
          { label: "Management" },
          { label: "Orders", href: "/orders" },
          { label: "ORD-123" },
        ]}
      />,
    );
    // Section is plain text, not a link.
    expect(screen.queryByRole("link", { name: "Management" })).toBeNull();
    // Nav item is a link to its list.
    expect(screen.getByRole("link", { name: "Orders" })).toHaveAttribute("href", "/orders");
    // Current entity is the aria-current page: a disabled, non-navigable crumb
    // (shadcn marks it role="link" aria-disabled, but it is not an anchor href).
    const current = screen.getByText("ORD-123");
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current).toHaveAttribute("aria-disabled", "true");
    expect(current.tagName).toBe("SPAN");
    expect(current).not.toHaveAttribute("href");
  });

  it("Title-Cases labels for display but leaves acronyms/codes untouched", () => {
    render(
      <Breadcrumbs
        crumbs={[
          { label: "Management" },
          { label: "Reports", href: "/reports" },
          { label: "oils — by SKU (billed)" },
        ]}
      />,
    );
    // Each word is capitalised; the SKU acronym and parens survive.
    expect(screen.getByText("Oils — By SKU (Billed)")).toBeInTheDocument();
    // An all-caps order code is unchanged (no lowercase to touch).
    expect(screen.getByRole("link", { name: "Reports" })).toBeInTheDocument();
  });

  it("leaves an intentionally-cased entity crumb (camelCase proper noun) untouched", () => {
    render(
      <Breadcrumbs
        crumbs={[
          { label: "Management" },
          { label: "Customers", href: "/customers" },
          { label: "eBiz Solutions" },
        ]}
      />,
    );
    // A word that already contains an uppercase letter is preserved verbatim, so
    // the breadcrumb matches the page title instead of showing "EBiz Solutions".
    expect(screen.getByText("eBiz Solutions")).toBeInTheDocument();
  });

  it("renders a `raw` crumb verbatim (no Title-Case) so it matches the page heading", () => {
    render(
      <Breadcrumbs
        crumbs={[
          { label: "Management" },
          { label: "Reports", href: "/reports" },
          { label: "Executive sales by segment", raw: true },
        ]}
      />,
    );
    // A dynamic entity crumb marked `raw` keeps its own sentence case — it reads
    // exactly as the report's own page heading, not "Executive Sales By Segment".
    expect(screen.getByText("Executive sales by segment")).toBeInTheDocument();
    expect(screen.queryByText("Executive Sales By Segment")).toBeNull();
  });

  it("renders a mobile ellipsis only when there are middle crumbs (3+ steps)", () => {
    // 2-step list trail → no ellipsis.
    const { rerender, container } = render(
      <Breadcrumbs crumbs={[{ label: "Management" }, { label: "Orders" }]} />,
    );
    expect(within(container).queryByText("More")).toBeNull();
    // 3-step detail trail → the shadcn ellipsis (sr-only "More") appears.
    rerender(
      <Breadcrumbs
        crumbs={[
          { label: "Management" },
          { label: "Orders", href: "/orders" },
          { label: "ORD-123" },
        ]}
      />,
    );
    expect(within(container).getByText("More")).toBeInTheDocument();
  });
});
