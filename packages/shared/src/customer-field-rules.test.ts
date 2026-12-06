import { describe, expect, it } from "vitest";
import {
  isCustomerText,
  isCustomerGst,
  isCustomerPan,
  isCustomerEmail,
  normalizeCustomerCode,
} from "./customer-field-rules.js";

describe("customer field rules", () => {
  it("accepts real-world names and rejects symbols / emoji", () => {
    expect(isCustomerText("A & B Traders Pvt. Ltd.")).toBe(true);
    expect(isCustomerText("O'Brien (Śrí)")).toBe(true);
    expect(isCustomerText("12/A, MG Road")).toBe(true);
    expect(isCustomerText("Raj <script>")).toBe(false);
    expect(isCustomerText("Shop 🛢️")).toBe(false);
    expect(isCustomerText("Acme$")).toBe(false);
  });

  it("validates GST / PAN / email case-insensitively", () => {
    expect(isCustomerGst("29abcde1234f1z5")).toBe(true);
    expect(isCustomerGst("SHORT")).toBe(false);
    expect(isCustomerPan("abcde1234f")).toBe(true);
    expect(isCustomerPan("ABCDE12345")).toBe(false);
    expect(isCustomerEmail("shop@example.com")).toBe(true);
    expect(isCustomerEmail("not-an-email")).toBe(false);
  });

  it("normalizes a code to trimmed upper-case, blank → null", () => {
    expect(normalizeCustomerCode("  29abcde1234f1z5 ")).toBe("29ABCDE1234F1Z5");
    expect(normalizeCustomerCode("")).toBeNull();
    expect(normalizeCustomerCode("   ")).toBeNull();
    expect(normalizeCustomerCode(null)).toBeNull();
    expect(normalizeCustomerCode(undefined)).toBeNull();
  });
});
