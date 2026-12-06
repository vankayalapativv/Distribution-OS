import { describe, expect, it, vi, beforeEach } from "vitest";

const { requireSessionRole, requireAuthToken, canAccessSection, canPerformAction, dashboardForRole, redirect } =
  vi.hoisted(() => ({
    requireSessionRole: vi.fn(),
    requireAuthToken: vi.fn(async () => "jwt"),
    canAccessSection: vi.fn(() => true),
    canPerformAction: vi.fn(() => true),
    dashboardForRole: vi.fn(() => "/home"),
    redirect: vi.fn((to: string) => {
      throw new Error(`REDIRECT:${to}`);
    }),
  }));

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/features/auth/auth-role", () => ({
  canAccessSection: (...a: unknown[]) => canAccessSection(...(a as [])),
  canPerformAction: (...a: unknown[]) => canPerformAction(...(a as [])),
  dashboardForRole: (...a: unknown[]) => dashboardForRole(...(a as [])),
  requireSessionRole: (...a: unknown[]) => requireSessionRole(...(a as [])),
}));
vi.mock("@/features/auth/server-session", () => ({ requireAuthToken: () => requireAuthToken() }));
vi.mock("@/features/customers/customers-api", () => ({ getActionConfig: () => ({ apiBaseUrl: "http://api" }) }));
vi.mock("@/features/customers/customer-create-view", () => ({ CustomerCreateView: () => null }));

import NewCustomerPage from "./page";
import { CustomerCreateView } from "@/features/customers/customer-create-view";

beforeEach(() => {
  canAccessSection.mockReturnValue(true);
  canPerformAction.mockReturnValue(true);
  requireSessionRole.mockResolvedValue({ role: "SUPER_ADMIN" });
});

describe("NewCustomerPage", () => {
  it("renders the create view with role + action config for an allowed user", async () => {
    const el = await NewCustomerPage();
    expect(el.type).toBe(CustomerCreateView);
    expect(el.props.role).toBe("SUPER_ADMIN");
    expect(el.props.actionConfig).toEqual({ apiBaseUrl: "http://api", authToken: "jwt" });
  });

  it("redirects a user who cannot access the customers section", async () => {
    canAccessSection.mockReturnValue(false);
    await expect(NewCustomerPage()).rejects.toThrow("REDIRECT:/home");
  });

  it("redirects a user who lacks the customers.edit capability", async () => {
    canPerformAction.mockReturnValue(false);
    await expect(NewCustomerPage()).rejects.toThrow("REDIRECT:/home");
  });
});
