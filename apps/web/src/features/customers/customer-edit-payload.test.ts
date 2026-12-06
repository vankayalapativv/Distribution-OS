import { describe, expect, it } from "vitest";
import { buildEditPayload, validateEditPayload } from "./customer-edit-payload";

/** A built edit payload with every field valid; override to exercise one rule. */
const bodyWith = (over: Record<string, string> = {}) => {
  const fd = new FormData();
  const base: Record<string, string> = {
    legalName: "Raj Motors",
    tradeName: "",
    customerName: "",
    phone: "9876543210",
    gstNumber: "",
    panNumber: "",
    addressStreet: "12/A, MG Road",
    addressCity: "Hyderabad",
    addressState: "Telangana",
    email: "",
    creditLimit: "50000",
    creditDays: "30",
  };
  for (const [k, v] of Object.entries({ ...base, ...over })) fd.set(k, v);
  return buildEditPayload(fd, { customerType: "retail", segments: ["Car"] });
};

describe("buildEditPayload", () => {
  it("maps form fields and joins segments", () => {
    const fd = new FormData();
    fd.set("legalName", "Raj Motors");
    fd.set("phone", "9876543210");
    fd.set("creditDays", "30");
    fd.set("addressLandmark", "Near temple");

    const body = buildEditPayload(fd, { customerType: "retail", segments: ["Car", "2W"] });
    expect(body.legalName).toBe("Raj Motors");
    expect(body.customerType).toBe("retail");
    expect(body.segment).toBe("Car,2W");
    expect(body.phone).toBe("+919876543210");
    expect(body.creditDays).toBe(30);
    expect(body.addressLandmark).toBe("Near temple");
  });

  it("sends a null segment when none are selected", () => {
    const body = buildEditPayload(new FormData(), { customerType: "retail", segments: [] });
    expect(body.segment).toBeNull();
    expect(body.legalName).toBeNull();
  });
});

describe("validateEditPayload", () => {
  it("passes a well-formed edit", () => {
    expect(validateEditPayload(bodyWith())).toEqual({});
  });

  it("requires the legal name", () => {
    expect(validateEditPayload(bodyWith({ legalName: "" })).legalName).toBe(
      "Enter the customer's legal name.",
    );
  });

  it("rejects symbols / emoji in names & address but allows business punctuation", () => {
    const msg = "Use only letters, numbers, spaces and . , - & ' / ( ).";
    expect(validateEditPayload(bodyWith({ legalName: "Raj <script>" })).legalName).toBe(msg);
    expect(validateEditPayload(bodyWith({ addressCity: "Hyderabad$" })).addressCity).toBe(msg);
    expect(validateEditPayload(bodyWith({ legalName: "Raj 🛢️" })).legalName).toBe(msg);
    // "A & B Traders Pvt. Ltd." + "O'Brien (Śrí)" + "12/A, MG Road" are clean.
    expect(
      validateEditPayload(bodyWith({ legalName: "A & B Traders Pvt. Ltd.", customerName: "O'Brien (Śrí)" })),
    ).toEqual({});
  });

  it("validates GST / PAN / email formats when present (case-insensitive)", () => {
    expect(validateEditPayload(bodyWith({ gstNumber: "SHORT" })).gstNumber).toBe(
      "GST number must be 15 characters (A–Z, 0–9).",
    );
    expect(validateEditPayload(bodyWith({ panNumber: "ABCDE12345" })).panNumber).toBe(
      "Enter a valid 10-character PAN (e.g. ABCDE1234F).",
    );
    expect(validateEditPayload(bodyWith({ email: "not-an-email" })).email).toBe(
      "Enter a valid email address.",
    );
    expect(validateEditPayload(bodyWith({ gstNumber: "29abcde1234f1z5", panNumber: "abcde1234f" }))).toEqual({});
  });

  it("does not require address fields (blank = keep stored value)", () => {
    expect(validateEditPayload(bodyWith({ addressStreet: "", addressCity: "", addressState: "" }))).toEqual({});
  });

  it("skips legacy non-conforming fields the user didn't change (changed-field-only)", () => {
    // The customer already stores a malformed GST + a name with an old symbol. The
    // form re-sends them unchanged; with the baseline passed, they must NOT block.
    const legacy = { legalName: "Raj <old> Motors", gstNumber: "BADGST", email: "legacy@x" };
    const body = bodyWith(legacy);
    expect(validateEditPayload(body, { legalName: "Raj <old> Motors", gstNumber: "BADGST", email: "legacy@x" })).toEqual(
      {},
    );
    // Without the baseline the same payload is fully re-validated and flags them.
    expect(validateEditPayload(body).legalName).toBeDefined();
    expect(validateEditPayload(body).gstNumber).toBeDefined();
  });

  it("still flags a field the user changes to an invalid value, even from a legacy base", () => {
    const body = bodyWith({ gstNumber: "STILLBAD", legalName: "Raj <new>" });
    const errors = validateEditPayload(body, { gstNumber: "OTHERBAD", legalName: "Raj Motors" });
    expect(errors.gstNumber).toBe("GST number must be 15 characters (A–Z, 0–9).");
    expect(errors.legalName).toBe("Use only letters, numbers, spaces and . , - & ' / ( ).");
  });

  it("treats a GST changed only in case as unchanged (canonical compare)", () => {
    // stored canonical "29ABCDE1234F1Z5"; user retypes lower-case → no new error.
    const body = bodyWith({ gstNumber: "29abcde1234f1z5" });
    expect(validateEditPayload(body, { gstNumber: "29ABCDE1234F1Z5" })).toEqual({});
  });
});
