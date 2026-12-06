import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();
const cacheCustomer = vi.fn();
const handleCreate = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
// Capture the onCreated callback the view hands to the hook so we can fire it.
let onCreated: ((c: { id: string; legalName: string }) => void) | undefined;

vi.mock("@/features/shell/dashboard-shell", () => ({
  DashboardShell: (p: { children: React.ReactNode; crumb?: string }) => (
    <div>
      <span>crumb:{p.crumb}</span>
      {p.children}
    </div>
  ),
}));
vi.mock("@/components/data-table/query-provider", () => ({
  withQueryClient: (C: (p: unknown) => React.ReactNode) => C,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock }) }));
vi.mock("@/features/orders/search-select", () => ({ SearchSelect: () => <div>se-picker</div> }));
vi.mock("./customers-form-fields", () => ({ CustomerFormFields: () => <div>form-fields</div> }));
vi.mock("./customers-cache", () => ({ cacheCustomer: (...a: unknown[]) => cacheCustomer(...a) }));
vi.mock("./use-create-customer", () => ({
  useCreateCustomer: (_cfg: unknown, cb: (c: { id: string; legalName: string }) => void) => {
    onCreated = cb;
    return {
      customerType: "retail",
      setCustomerType: vi.fn(),
      segments: ["Car"],
      setSegments: vi.fn(),
      salesExecutiveId: "u1",
      setSalesExecutiveId: vi.fn(),
      isCreating: false,
      errors: {},
      submitError: null,
      requiredTextFilled: true,
      salesExecutives: [],
      seLoading: false,
      seError: null,
      reset: vi.fn(),
      handleCreate,
      revalidate: vi.fn(),
      onFormInput: vi.fn(),
    };
  },
}));

import { CustomerCreateView } from "./customer-create-view";

const cfg = { apiBaseUrl: "x", authToken: "t" };

afterEach(() => {
  pushMock.mockClear();
  cacheCustomer.mockClear();
  handleCreate.mockClear();
  onCreated = undefined;
});

describe("CustomerCreateView", () => {
  it("renders the Add-customer card under the Customers crumb", () => {
    render(<CustomerCreateView role="SUPER_ADMIN" actionConfig={cfg} />);
    expect(screen.getByRole("heading", { name: "Add customer" })).toBeInTheDocument();
    expect(screen.getByText("crumb:Add customer")).toBeInTheDocument();
    expect(screen.getByText("se-picker")).toBeInTheDocument();
    expect(screen.getByText("form-fields")).toBeInTheDocument();
  });

  it("Cancel returns to the customers list", () => {
    render(<CustomerCreateView role="SUPER_ADMIN" actionConfig={cfg} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(pushMock).toHaveBeenCalledWith("/customers");
  });

  it("submits via the hook's handleCreate", () => {
    render(<CustomerCreateView role="MANAGER" actionConfig={cfg} />);
    fireEvent.click(screen.getByRole("button", { name: "Create customer" }));
    expect(handleCreate).toHaveBeenCalled();
  });

  it("on success seeds the cache and redirects to the new customer's detail page", () => {
    render(<CustomerCreateView role="SUPER_ADMIN" actionConfig={cfg} />);
    onCreated?.({ id: "new-c1", legalName: "Raj Motors" });
    expect(cacheCustomer).toHaveBeenCalledWith({ id: "new-c1", legalName: "Raj Motors" });
    expect(pushMock).toHaveBeenCalledWith("/customers/new-c1");
  });
});
