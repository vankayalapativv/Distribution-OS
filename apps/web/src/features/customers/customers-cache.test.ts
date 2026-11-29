import { describe, expect, it } from "vitest";
import {
  cacheCustomer,
  cacheCustomerHint,
  getCachedCustomer,
  getCachedCustomerName,
} from "./customers-cache";
import type { Customer } from "./customers-api";

describe("customers-cache", () => {
  it("caches a customer by id and reads it back; misses are undefined", () => {
    const c = { id: "c1", legalName: "Ravi Motors" } as unknown as Customer;
    cacheCustomer(c);
    expect(getCachedCustomer("c1")).toBe(c);
    expect(getCachedCustomer("nope")).toBeUndefined();
  });

  it("ignores a customer with no id (the guard's false branch)", () => {
    cacheCustomer({ id: "" } as unknown as Customer);
    expect(getCachedCustomer("")).toBeUndefined();
  });

  it("stores a name-only hint and reads it via getCachedCustomerName", () => {
    cacheCustomerHint("h1", "Sri Lakshmi Traders");
    expect(getCachedCustomerName("h1")).toBe("Sri Lakshmi Traders");
    // Missing / partial args are ignored (the guard's false branches).
    cacheCustomerHint("h2", "");
    cacheCustomerHint(null, "X");
    expect(getCachedCustomerName("h2")).toBeUndefined();
  });

  it("prefers the full cached customer's name over a hint", () => {
    cacheCustomerHint("c2", "Old Hint Name");
    cacheCustomer({ id: "c2", legalName: "Authoritative Name" } as unknown as Customer);
    expect(getCachedCustomerName("c2")).toBe("Authoritative Name");
  });
});
