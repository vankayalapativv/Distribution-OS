import { describe, expect, it } from "vitest";
import { parseProductsRows } from "./products-import";

const row = (over: Record<string, string> = {}): Record<string, string> => ({
  "Product Name": "Fuchs Titan 5W-30", Brand: "Fuchs", Unit: "litres",
  Segments: "Car, 2W", HSN: "27101980", "Pack Size (L)": "5", ...over,
});

describe("parseProductsRows", () => {
  it("skips blank-name, absent-name and the example 'delete this row' rows", () => {
    expect(parseProductsRows([
      {},
      row({ "Product Name": "" }),
      row({ "Product Name": "Example Oil (delete this row)" }),
    ])).toEqual([]);
  });

  it("merges rows sharing name+brand into one product, one pack each (sorted intake)", () => {
    const out = parseProductsRows([row({ "Pack Size (L)": "5" }), row({ "Pack Size (L)": "1" })]);
    expect(out).toHaveLength(1);
    expect(out[0].product.packs).toEqual([{ packSize: 5 }, { packSize: 1 }]);
    expect(out[0].error).toBeNull();
  });

  it("normalises the name (NBSP → space, collapses runs, trims)", () => {
    const out = parseProductsRows([row({ "Product Name": "  Fuchs  Titan   5W-30 " })]);
    expect(out[0].product.productName).toBe("Fuchs Titan 5W-30");
  });

  it("parses a quantity product (no pack rows, error-free)", () => {
    const out = parseProductsRows([row({ Unit: "quantity", Segments: "Car", "Pack Size (L)": "", HSN: "63079090" })]);
    expect(out[0].product.unit).toBe("quantity");
    expect(out[0].product.packs).toEqual([]);
    expect(out[0].error).toBeNull();
  });

  it("drops non-positive pack sizes on a litres product", () => {
    const out = parseProductsRows([row({ "Pack Size (L)": "0" }), row({ "Pack Size (L)": "-2" })]);
    expect(out[0].product.packs).toEqual([]);
    expect(out[0].error).toBe("Add at least one pack size.");
  });

  it("splits segments on , ; / | and de-duplicates", () => {
    const out = parseProductsRows([row({ Segments: "Car; 2W/Car|3W" })]);
    expect(out[0].product.segments).toEqual(["Car", "2W", "3W"]);
  });

  it.each([
    [{ Brand: "" }, "Brand is required."],
    [{ HSN: "123" }, "HSN must be exactly 8 digits."],
    [{ Segments: "" }, "Pick at least one segment."],
    [{ Segments: "Spaceship" }, "Invalid segment: Spaceship."],
  ])("flags %o as %s", (over, msg) => {
    expect(parseProductsRows([row(over)])[0].error).toBe(msg);
  });

  it("defaults a missing/empty Unit to litres", () => {
    expect(parseProductsRows([row({ Unit: "" })])[0].product.unit).toBe("litres");
  });

  it("de-duplicates repeated pack sizes within one product (matches server dedup)", () => {
    const out = parseProductsRows([row({ "Pack Size (L)": "5" }), row({ "Pack Size (L)": "5" }), row({ "Pack Size (L)": "1" })]);
    expect(out).toHaveLength(1);
    expect(out[0].product.packs).toEqual([{ packSize: 5 }, { packSize: 1 }]);
    expect(out[0].error).toBeNull();
  });

  it("flags a same-name-different-brand second row as a conflict (name is unique catalogue-wide)", () => {
    const out = parseProductsRows([
      row({ "Product Name": "Clash Oil", Brand: "Arzol" }),
      row({ "Product Name": "Clash Oil", Brand: "Fuchs" }),
    ]);
    expect(out).toHaveLength(2);
    expect(out[0].error).toBeNull();                 // first keeps the name
    expect(out[0].product.brand).toBe("Arzol");
    expect(out[1].error).toMatch(/already used by another row/i); // second flagged up front
    expect(out[1].product.brand).toBe("Fuchs");
  });

  it("matches the name conflict case-insensitively", () => {
    const out = parseProductsRows([
      row({ "Product Name": "Clash Oil", Brand: "Arzol" }),
      row({ "Product Name": "CLASH OIL", Brand: "Fuchs" }),
    ]);
    expect(out[0].error).toBeNull();
    expect(out[1].error).toMatch(/already used by another row/i);
  });

  it("flags a product whose rows disagree on Unit (first row fixes the unit)", () => {
    const out = parseProductsRows([
      row({ "Product Name": "Mixed Unit", Unit: "litres", "Pack Size (L)": "5" }),
      row({ "Product Name": "Mixed Unit", Unit: "quantity", "Pack Size (L)": "" }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].product.unit).toBe("litres");       // first row wins
    expect(out[0].error).toMatch(/disagree on Unit/i);
  });

  it("flags the reverse unit disagreement (quantity first) and drops the stray litres pack", () => {
    // Quantity-first locks unit to quantity, so the later litres row's pack is
    // excluded (packs stays []); the unit-disagreement error must win over the
    // "Add at least one pack size" that would otherwise fire.
    const out = parseProductsRows([
      row({ "Product Name": "Rev Unit", Unit: "quantity", "Pack Size (L)": "" }),
      row({ "Product Name": "Rev Unit", Unit: "litres", "Pack Size (L)": "5" }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].product.unit).toBe("quantity");     // first row wins
    expect(out[0].product.packs).toEqual([]);          // stray litres pack dropped
    expect(out[0].error).toMatch(/disagree on Unit/i); // root cause, not the pack error
  });

  it("does not let an INVALID first row block a valid same-name row (mirrors server precedence)", () => {
    // First row fails field validation (bad HSN) → never sent, never claims the
    // name; the second (valid) row must stay importable, not be flagged a dup.
    const out = parseProductsRows([
      row({ "Product Name": "Edge Oil", Brand: "Arzol", HSN: "123" }),
      row({ "Product Name": "Edge Oil", Brand: "Fuchs" }),
    ]);
    expect(out[0].error).toBe("HSN must be exactly 8 digits.");
    expect(out[1].error).toBeNull();
  });

  it("tolerates a row missing every column but the name (all cells default)", () => {
    const out = parseProductsRows([{ "Product Name": "Lonely Product" }]);
    expect(out[0].product).toMatchObject({ brand: "", hsnCode: "", unit: "litres", segments: [], packs: [] });
    expect(out[0].error).toBe("Brand is required.");
  });
});
