import { describe, expect, it } from "vitest";
import { deriveCrumbs } from "./dashboard-nav";

describe("deriveCrumbs", () => {
  it("returns null for the home/Overview dashboard", () => {
    expect(deriveCrumbs("SUPER_ADMIN", "dashboard")).toBeNull();
    expect(deriveCrumbs("MANAGER", "dashboard")).toBeNull();
  });

  it("returns null when there is no active nav key", () => {
    expect(deriveCrumbs("SUPER_ADMIN", undefined)).toBeNull();
  });

  it("returns null when active isn't in this role's nav", () => {
    // Accountant has no Audit Logs item.
    expect(deriveCrumbs("ACCOUNTANT", "audit-logs")).toBeNull();
  });

  it("builds a 2-step list trail: [section, current item]", () => {
    expect(deriveCrumbs("SUPER_ADMIN", "orders")).toEqual([
      { label: "Management" },
      { label: "Orders" },
    ]);
  });

  it("builds a 3-step detail trail: [section, item-link, entity]", () => {
    expect(deriveCrumbs("SUPER_ADMIN", "orders", "ORD-123")).toEqual([
      { label: "Management" },
      { label: "Orders", href: "/orders" },
      { label: "ORD-123", raw: true },
    ]);
  });

  it("is role-aware: the same page sits under different sections per role", () => {
    // Collections → Management for SA/Manager, Finance for Accountant.
    expect(deriveCrumbs("MANAGER", "collections")?.[0]).toEqual({ label: "Management" });
    expect(deriveCrumbs("ACCOUNTANT", "collections")?.[0]).toEqual({ label: "Finance" });
  });

  it("uses the nav item's own href + label for the middle crumb", () => {
    expect(deriveCrumbs("SUPER_ADMIN", "users-teams", "Add user")).toEqual([
      { label: "Configure" },
      { label: "Users", href: "/settings/users" },
      { label: "Add user", raw: true },
    ]);
  });
});
