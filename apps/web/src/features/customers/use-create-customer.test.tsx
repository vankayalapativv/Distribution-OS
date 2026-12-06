import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type FormEvent, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiGet = vi.fn(async (..._a: unknown[]) => ({ salesExecutives: [{ id: "u1", name: "Ravi" }] }));
const apiRequest = vi.fn(
  async (..._a: unknown[]): Promise<unknown> => ({ id: "new-c1", legalName: "Raj Motors" }),
);
vi.mock("@/lib/api-client", () => ({
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiRequest: (...a: unknown[]) => apiRequest(...a),
  errorMessage: (_e: unknown, f: string) => f,
}));

import { useCreateCustomer } from "./use-create-customer";

const cfg = { apiBaseUrl: "x", authToken: "t" };
const wrap = (qc: QueryClient) => ({ children }: { readonly children: ReactNode }) =>
  createElement(QueryClientProvider, { client: qc }, children);

// A fake submit event carrying every required field at a valid value.
const submitEvent = () => {
  const form = document.createElement("form");
  const fields: Record<string, string> = {
    legalName: "Raj Motors",
    phone: "9876543210",
    addressStreet: "123, MG Road",
    addressCity: "Hyderabad",
    addressState: "Telangana",
    addressPincode: "500001",
    creditLimit: "50000",
    creditDays: "30",
  };
  form.innerHTML = Object.entries(fields)
    .map(([n, v]) => `<input name="${n}" value="${v}">`)
    .join("");
  return { preventDefault: vi.fn(), currentTarget: form } as unknown as FormEvent<HTMLFormElement>;
};

/** Fill the controlled (non-input) fields so only the FormData matters. */
const fillMeta = (result: { current: ReturnType<typeof useCreateCustomer> }) =>
  act(() => {
    result.current.setCustomerType("retail");
    result.current.setSegments(["Car"]);
    result.current.setSalesExecutiveId("u1");
  });

const setup = () => {
  const onCreated = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  const { result } = renderHook(() => useCreateCustomer(cfg, onCreated), { wrapper: wrap(qc) });
  return { result, onCreated, invalidate };
};

afterEach(() => {
  apiRequest.mockClear();
  apiGet.mockClear();
});

describe("useCreateCustomer", () => {
  it("loads the sales executives from the query", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.salesExecutives).toEqual([{ id: "u1", name: "Ravi" }]));
  });

  it("blocks submission with a validation error and does not POST", async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.handleCreate(submitEvent());
    });
    // Nothing picked yet → the SE assignment fails, surfaced as an inline field error.
    expect(result.current.errors.salesExecutiveId).toBe("Assign the customer to a sales executive.");
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("POSTs a valid customer (with an idempotency key) then invalidates + hands back the record + resets", async () => {
    const { result, onCreated, invalidate } = setup();
    fillMeta(result);
    await act(async () => {
      await result.current.handleCreate(submitEvent());
    });
    expect(apiRequest).toHaveBeenCalledWith(
      cfg,
      "POST",
      "/customers",
      expect.objectContaining({
        legalName: "Raj Motors",
        salesExecutiveId: "u1",
        segment: "Car",
        phone: "+919876543210",
        clientUuid: expect.any(String),
      }),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["customers"] });
    expect(onCreated).toHaveBeenCalledWith({ id: "new-c1", legalName: "Raj Motors" });
    expect(result.current.segments).toEqual([]); // reset
  });

  it("ignores a second submit while the first is still in flight (double-submit guard)", async () => {
    // A deferred apiRequest so the first call stays pending across the second.
    let resolveFirst: (v: unknown) => void = () => {};
    apiRequest.mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)));
    const { result } = setup();
    fillMeta(result);
    let first!: Promise<void>;
    act(() => {
      first = result.current.handleCreate(submitEvent()); // in flight, not awaited
    });
    await act(async () => {
      await result.current.handleCreate(submitEvent()); // should be ignored
    });
    expect(apiRequest).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveFirst({ id: "new-c1" });
      await first;
    });
  });

  it("does not redirect when the server returns no usable record", async () => {
    apiRequest.mockResolvedValueOnce({}); // 2xx but no id
    const { result, onCreated } = setup();
    fillMeta(result);
    await act(async () => {
      await result.current.handleCreate(submitEvent());
    });
    expect(onCreated).not.toHaveBeenCalled();
    expect(result.current.submitError).toMatch(/unexpected response/i);
  });

  it("surfaces a create error", async () => {
    apiRequest.mockRejectedValueOnce(new Error("no"));
    const { result } = setup();
    fillMeta(result);
    await act(async () => {
      await result.current.handleCreate(submitEvent());
    });
    expect(result.current.submitError).toBe("Failed to create customer.");
  });

  it("live-clears a field error on revalidate once the first submit has happened", async () => {
    const { result } = setup();
    // First submit with nothing picked → inline field errors appear.
    await act(async () => {
      await result.current.handleCreate(submitEvent());
    });
    expect(result.current.errors.salesExecutiveId).toBeTruthy();
    expect(result.current.errors.customerType).toBeTruthy();
    // The user now fills the controlled fields; revalidate with the new meta clears them.
    const ev = submitEvent();
    act(() =>
      result.current.revalidate(ev.currentTarget as unknown as HTMLFormElement, {
        customerType: "retail",
        segments: ["Car"],
        salesExecutiveId: "u1",
      }),
    );
    expect(result.current.errors.salesExecutiveId).toBeUndefined();
    expect(result.current.errors.customerType).toBeUndefined();
  });

  it("revalidate is a no-op before the first submit (no nagging while typing)", () => {
    const { result } = setup();
    const ev = submitEvent();
    act(() => result.current.revalidate(ev.currentTarget as unknown as HTMLFormElement));
    expect(result.current.errors).toEqual({});
  });

  it("requiredTextFilled starts false and flips true once every mandatory text field has data", () => {
    const { result } = setup();
    expect(result.current.requiredTextFilled).toBe(false);
    const ev = submitEvent(); // a form with every required text field filled
    act(() => result.current.onFormInput(ev.currentTarget as unknown as HTMLFormElement));
    expect(result.current.requiredTextFilled).toBe(true);
  });

  it("requiredTextFilled stays false while any mandatory text field is blank", () => {
    const { result } = setup();
    const form = document.createElement("form");
    const fields: Record<string, string> = {
      legalName: "Raj Motors",
      phone: "9876543210",
      addressStreet: "123, MG Road",
      addressCity: "", // ← the one blank mandatory field
      addressState: "Telangana",
      addressPincode: "500001",
      creditLimit: "50000",
      creditDays: "30",
    };
    form.innerHTML = Object.entries(fields)
      .map(([n, v]) => `<input name="${n}" value="${v}">`)
      .join("");
    act(() => result.current.onFormInput(form));
    expect(result.current.requiredTextFilled).toBe(false);
  });

  it("reset clears the controlled fields", () => {
    const { result } = setup();
    act(() => {
      result.current.setSegments(["Car"]);
      result.current.reset();
    });
    expect(result.current.segments).toEqual([]);
    expect(result.current.customerType).toBe("");
  });
});
