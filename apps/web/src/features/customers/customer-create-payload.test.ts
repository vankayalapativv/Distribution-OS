import { describe, expect, it } from "vitest";
import { parseCustomerForm, type CustomerFormMeta } from "./customer-create-payload";

/** A FormData with every required text field filled to a valid value; override
 *  individual keys to exercise one rule at a time. */
function formWith(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    legalName: "Raj Motors",
    tradeName: "",
    customerName: "",
    phone: "9876543210",
    alternativePhone: "",
    gstNumber: "",
    panNumber: "",
    aadharNumber: "",
    addressStreet: "123, MG Road",
    addressCity: "Hyderabad",
    addressState: "Telangana",
    addressPincode: "500001",
    email: "",
    creditLimit: "50000",
    creditDays: "30",
  };
  for (const [k, v] of Object.entries({ ...base, ...overrides })) fd.set(k, v);
  return fd;
}

const META: CustomerFormMeta = { customerType: "retail", segments: ["Car", "2W"], salesExecutiveId: "u1" };

// Each case below induces exactly one failing field, so the first message in
// the errors map is that field's message.
const errorOf = (fd: FormData, meta: CustomerFormMeta = META) => {
  const r = parseCustomerForm(fd, meta);
  return r.ok ? null : (Object.values(r.errors)[0] ?? null);
};

describe("parseCustomerForm — valid", () => {
  it("maps form fields + controlled meta into the POST body", () => {
    const r = parseCustomerForm(formWith(), META);
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    const b = r.payload;
    expect(b.salesExecutiveId).toBe("u1");
    expect(b.legalName).toBe("Raj Motors");
    expect(b.tradeName).toBeNull(); // blank → null
    expect(b.customerType).toBe("retail");
    expect(b.segment).toBe("Car,2W");
    expect(b.phone).toBe("+919876543210");
    expect(b.creditLimit).toBe(50000);
    expect(b.creditDays).toBe(30);
    expect(b.addressCity).toBe("Hyderabad");
    expect(b.addressState).toBe("Telangana");
    expect(b.gstNumber).toBeNull();
    expect(b.email).toBeNull();
    expect(b.alternativePhone).toBeNull();
  });

  it("normalises an alternative phone and trims optional fields", () => {
    const r = parseCustomerForm(formWith({ alternativePhone: "98765 43211", tradeName: " Raj " }), META);
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.payload.alternativePhone).toBe("+919876543211");
    expect(r.payload.tradeName).toBe("Raj");
  });
});

describe("parseCustomerForm — validation messages", () => {
  it("requires at least one segment", () => {
    expect(errorOf(formWith(), { ...META, segments: [] })).toBe("Select at least one segment.");
  });
  it("requires a sales executive", () => {
    expect(errorOf(formWith(), { ...META, salesExecutiveId: "" })).toBe(
      "Assign the customer to a sales executive.",
    );
  });
  it("requires a valid customer type", () => {
    expect(errorOf(formWith(), { ...META, customerType: "" })).toBe("Select a customer type.");
  });
  it("requires the legal name", () => {
    expect(errorOf(formWith({ legalName: "   " }))).toBe("Enter the customer's legal name.");
  });
  it("rejects a non-10-digit phone", () => {
    expect(errorOf(formWith({ phone: "12345" }))).toBe("Enter a valid 10-digit phone number.");
  });
  it("rejects a bad alternative phone when one is given", () => {
    expect(errorOf(formWith({ alternativePhone: "123" }))).toBe(
      "Enter a valid 10-digit alternative phone number.",
    );
  });
  it("requires address street / city / state / pincode", () => {
    expect(errorOf(formWith({ addressState: "" }))).toBe("Enter the state.");
    expect(errorOf(formWith({ addressPincode: "12" }))).toBe("Enter a valid 6-digit pincode.");
  });
  it("validates GST + PAN formats when provided", () => {
    expect(errorOf(formWith({ gstNumber: "SHORT" }))).toBe("GST number must be 15 characters (A–Z, 0–9).");
    expect(errorOf(formWith({ panNumber: "AAA" }))).toBe("Enter a valid 10-character PAN (e.g. ABCDE1234F).");
    // right length, wrong PAN shape (last char must be a letter)
    expect(errorOf(formWith({ panNumber: "ABCDE12345" }))).toBe(
      "Enter a valid 10-character PAN (e.g. ABCDE1234F).",
    );
  });
  it("accepts a well-formed GST + PAN (upper-cased)", () => {
    const r = parseCustomerForm(formWith({ gstNumber: "29ABCDE1234F1Z5", panNumber: "ABCDE1234F" }), META);
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.payload.gstNumber).toBe("29ABCDE1234F1Z5");
    expect(r.payload.panNumber).toBe("ABCDE1234F");
  });
  it("rejects symbols / emoji in names & address but allows real-world punctuation", () => {
    const msg = "Use only letters, numbers, spaces and . , - & ' / ( ).";
    expect(errorOf(formWith({ legalName: "Raj <script> Motors" }))).toBe(msg);
    expect(errorOf(formWith({ legalName: "Raj Motors 🛢️" }))).toBe(msg);
    expect(errorOf(formWith({ addressCity: "Hyderabad$" }))).toBe(msg);
    // Accented letters, ampersand, apostrophe, dot, slash, parens all pass.
    const r = parseCustomerForm(
      formWith({ legalName: "A & B Traders Pvt. Ltd.", customerName: "O'Brien (Śrí)", addressStreet: "12/A, MG Road" }),
      META,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.payload.legalName).toBe("A & B Traders Pvt. Ltd.");
  });
  it("validates an email when provided", () => {
    expect(errorOf(formWith({ email: "not-an-email" }))).toBe("Enter a valid email address.");
  });
  it("requires credit limit + days and rejects negatives", () => {
    expect(errorOf(formWith({ creditLimit: "" }))).toBe("Enter the credit limit.");
    expect(errorOf(formWith({ creditDays: "-1" }))).toBe("Credit days can't be negative.");
  });
  it("returns a per-field errors map keyed by field name (not a single message)", () => {
    const r = parseCustomerForm(formWith({ legalName: "", phone: "12", gstNumber: "SHORT" }), {
      ...META,
      segments: [],
    });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("expected invalid");
    expect(r.errors.legalName).toBe("Enter the customer's legal name.");
    expect(r.errors.phone).toBe("Enter a valid 10-digit phone number.");
    expect(r.errors.gstNumber).toBe("GST number must be 15 characters (A–Z, 0–9).");
    expect(r.errors.segments).toBe("Select at least one segment.");
  });
});
