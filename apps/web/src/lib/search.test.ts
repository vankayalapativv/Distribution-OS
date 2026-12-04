import { describe, expect, it } from "vitest";
import { searchKey, searchMatch, searchMatchAny } from "./search";

describe("searchKey", () => {
  it("lowercases and keeps only letters + numbers", () => {
    expect(searchKey("GL-4")).toBe("gl4");
    expect(searchKey("20W-40")).toBe("20w40");
    expect(searchKey("CUST-001")).toBe("cust001");
  });
  it("drops spaces and all punctuation", () => {
    expect(searchKey("g l 4")).toBe("gl4");
    expect(searchKey("  Titan / UTTO  ")).toBe("titanutto");
    expect(searchKey("99597-14221")).toBe("9959714221");
  });
  it("is empty when nothing alphanumeric is typed", () => {
    expect(searchKey("")).toBe("");
    expect(searchKey("--- / %")).toBe("");
  });
});

describe("searchMatch", () => {
  it("matches ignoring punctuation and spaces on both sides", () => {
    expect(searchMatch("GL-4", searchKey("gl4"))).toBe(true);
    expect(searchMatch("20W-40", searchKey("20 w 40"))).toBe(true);
    expect(searchMatch("Titan UTTO GL-4", searchKey("gl-4"))).toBe(true);
  });
  it("does not match a different alphanumeric key", () => {
    expect(searchMatch("GL-4", searchKey("gl5"))).toBe(false);
  });
  it("matches everything when the query key is empty", () => {
    expect(searchMatch("anything", "")).toBe(true);
  });
});

describe("searchMatchAny", () => {
  it("matches when any field contains the key", () => {
    expect(searchMatchAny(["Balaji Traders", "CUST-009", null], searchKey("cust009"))).toBe(true);
    expect(searchMatchAny(["Balaji Traders", "CUST-009"], searchKey("balaji"))).toBe(true);
  });
  it("is false when no field matches", () => {
    expect(searchMatchAny(["Balaji Traders", "CUST-009"], searchKey("xyz"))).toBe(false);
  });
  it("matches all on empty key", () => {
    expect(searchMatchAny([null, undefined, "x"], "")).toBe(true);
  });
});
