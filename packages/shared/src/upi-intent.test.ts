import { describe, expect, it } from "vitest";
import { buildUpiIntent } from "./upi-intent.js";

describe("buildUpiIntent", () => {
  it("builds an open-amount UPI intent with payee, name, currency and note", () => {
    const uri = buildUpiIntent("acme@okhdfc", "Acme Lubricants", "BAL/26-27/2000");
    expect(uri).toBe(
      "upi://pay?pa=acme%40okhdfc&pn=Acme%20Lubricants&cu=INR&tn=BAL%2F26-27%2F2000",
    );
  });

  it("carries NO amount parameter — the payer must stay free to send any amount", () => {
    const uri = buildUpiIntent("acme@okhdfc", "Acme Lubricants", "BAL/26-27/2000");
    // The whole point of the open-amount QR: never pin `am=`.
    expect(uri).not.toMatch(/[?&]am=/);
  });

  it("keeps the required UPI params", () => {
    const uri = buildUpiIntent("acme@okhdfc", "Acme Lubricants", "INV-1");
    expect(uri.startsWith("upi://pay?")).toBe(true);
    const query = new URLSearchParams(uri.slice("upi://pay?".length));
    expect(query.get("pa")).toBe("acme@okhdfc");
    expect(query.get("pn")).toBe("Acme Lubricants");
    expect(query.get("cu")).toBe("INR");
    expect(query.get("tn")).toBe("INV-1");
    expect(query.has("am")).toBe(false);
  });

  it("percent-encodes reserved characters in every field", () => {
    const uri = buildUpiIntent("pay&id=x", "A & B / Co", "N#1 2");
    expect(uri).toContain("pa=pay%26id%3Dx");
    expect(uri).toContain("pn=A%20%26%20B%20%2F%20Co");
    expect(uri).toContain("tn=N%231%202");
    expect(uri).not.toMatch(/[?&]am=/);
  });

  it("tolerates an empty payee name (open-amount QR still valid)", () => {
    const uri = buildUpiIntent("acme@okhdfc", "", "INV-2");
    expect(uri).toContain("pn=&");
    expect(uri).toContain("pa=acme%40okhdfc");
    expect(uri).toContain("tn=INV-2");
  });
});
