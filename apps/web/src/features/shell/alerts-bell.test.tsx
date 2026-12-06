import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// next/link → a plain anchor so href/role are assertable in jsdom.
vi.mock("next/link", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ href, children, ...rest }: any) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));
// The island is wrapped in its own QueryClient — unwrap so the inner renders directly.
vi.mock("@/components/data-table/query-provider", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  withQueryClient: (C: any) => C,
}));

let perms: Record<string, boolean> = {};
let alertsOpen = 0;
vi.mock("./permissions-context", () => ({ useServerPermissions: () => perms }));
vi.mock("./use-badge-counts", () => ({ useBadgeCounts: () => ({ alertsOpen }) }));

import { AlertsBell } from "./alerts-bell";

beforeEach(() => {
  perms = {};
  alertsOpen = 0;
});
afterEach(() => vi.clearAllMocks());

describe("AlertsBell", () => {
  it("shows the bell linking to /alerts with the open count", () => {
    alertsOpen = 3;
    render(<AlertsBell role="SUPER_ADMIN" />);
    const link = screen.getByRole("link", { name: "Alerts — 3 open" });
    expect(link).toHaveAttribute("href", "/alerts");
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("caps the badge at 9+ for large counts", () => {
    alertsOpen = 12;
    render(<AlertsBell role="SUPER_ADMIN" />);
    expect(screen.getByText("9+")).toBeInTheDocument();
  });

  it("shows no number badge (plain bell) at zero", () => {
    perms = { "section:alerts": true };
    alertsOpen = 0;
    render(<AlertsBell role="MANAGER" />);
    // Link is still there, just no count.
    expect(screen.getByRole("link", { name: "Alerts" })).toHaveAttribute("href", "/alerts");
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("SUPER_ADMIN always sees the bell even if the section map says false", () => {
    perms = { "section:alerts": false };
    alertsOpen = 1;
    render(<AlertsBell role="SUPER_ADMIN" />);
    expect(screen.getByRole("link", { name: /Alerts/ })).toBeInTheDocument();
  });

  it("hides the bell when section:alerts is denied for a non-admin", () => {
    perms = { "section:alerts": false };
    alertsOpen = 5;
    const { container } = render(<AlertsBell role="ACCOUNTANT" />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows the bell for a non-admin only when the section is granted", () => {
    perms = { "section:alerts": true };
    alertsOpen = 2;
    render(<AlertsBell role="ACCOUNTANT" />);
    expect(screen.getByRole("link", { name: "Alerts — 2 open" })).toBeInTheDocument();
  });

  it("hides the bell for a non-admin when the section key is absent (=== true gate)", () => {
    perms = {}; // no section:alerts entry → not granted
    alertsOpen = 4;
    const { container } = render(<AlertsBell role="MANAGER" />);
    expect(container.firstChild).toBeNull();
  });
});
