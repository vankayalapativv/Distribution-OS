import { PRODUCT_SEGMENTS } from "./chip-toggle";

// Template builder lives in a sibling file; re-exported so importers are unchanged.
export { PRODUCT_COLUMNS, downloadProductsTemplate } from "./products-import-template";

/** Max products accepted in one upload. Mirrors the API's `MAX_BULK_PRODUCTS`
 *  (apps/api/src/services/products.ts) — keep the two in sync. Enforced on the
 *  client only to give a clear message before sending; the server is authoritative. */
export const MAX_IMPORT_PRODUCTS = 500;

export interface BulkPack { packSize: number }
export interface BulkProductInput {
  productName: string;
  brand: string;
  hsnCode: string;
  unit: "litres" | "quantity";
  segments: string[];
  packs: BulkPack[];
}

/** One product in the review table: the parsed input + a client-side error (if any)
 *  and later the server's per-row error after Confirm. */
export interface ProductReviewRow {
  product: BulkProductInput;
  error: string | null;
  serverError?: string | null;
}

/** Mirror the server's product-name normalisation (NBSP → space, collapse, trim). */
function normName(name: string): string {
  return name.replaceAll(" ", " ").replaceAll(/\s+/g, " ").trim();
}

function toNum(v: string): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseSegments(cell: string): string[] {
  return [...new Set(cell.split(/[,;/|]/).map((s) => s.trim()).filter(Boolean))];
}

function validate(p: BulkProductInput): string | null {
  if (!p.brand) return "Brand is required.";
  if (!/^\d{8}$/.test(p.hsnCode)) return "HSN must be exactly 8 digits.";
  if (p.segments.length === 0) return "Pick at least one segment.";
  const badSeg = p.segments.find((s) => !(PRODUCT_SEGMENTS as readonly string[]).includes(s));
  if (badSeg) return `Invalid segment: ${badSeg}.`;
  if (p.unit === "litres" && p.packs.length === 0) return "Add at least one pack size.";
  return null;
}

/**
 * Group the sheet rows into products (rows sharing Product Name + Brand merge,
 * each contributing one pack) and validate each client-side. Blank-name rows and
 * the greyed example row are ignored.
 */
export function parseProductsRows(rows: Record<string, string>[]): ProductReviewRow[] {
  const order: string[] = [];
  const byKey = new Map<string, BulkProductInput>();
  // Keys whose rows disagree on Unit — a product's unit is fixed by its first
  // row, so a later "quantity" row on a "litres" product (or vice-versa) would
  // otherwise be silently dropped/ignored. Flag it as an error instead.
  const unitConflict = new Set<string>();
  for (const r of rows) {
    const name = normName(r["Product Name"] ?? "");
    if (!name || name.toLowerCase().includes("delete this row")) continue;
    const brand = (r.Brand ?? "").trim();
    const key = `${name.toLowerCase()}||${brand.toLowerCase()}`;
    const rowUnit = (r.Unit ?? "").trim().toLowerCase() === "quantity" ? "quantity" : "litres";
    let p = byKey.get(key);
    if (!p) {
      p = {
        productName: name,
        brand,
        hsnCode: (r.HSN ?? "").trim(),
        unit: rowUnit,
        segments: parseSegments(r.Segments ?? ""),
        packs: [],
      };
      byKey.set(key, p);
      order.push(key);
    } else if (p.unit !== rowUnit) {
      unitConflict.add(key);
    }
    const size = toNum(r["Pack Size (L)"] ?? "");
    // Dedupe pack sizes within a product — the server collapses repeats to a
    // single pack, so the review must show (and count) what is actually saved.
    if (p.unit === "litres" && size !== null && !p.packs.some((pk) => pk.packSize === size)) {
      p.packs.push({ packSize: size });
    }
  }
  // Product names are unique across the WHOLE catalogue (the DB index is on name
  // alone, not name+brand). Two otherwise-valid rows with the same name under
  // different brands are a conflict: the first wins, each later one is flagged
  // here so it shows red up front instead of being silently dropped by the
  // server as "repeated in the file". Error precedence per row below:
  // unit-conflict → field validation → name-uniqueness (among otherwise-valid rows).
  const seenNames = new Set<string>();
  return order.map((key) => {
    const product = byKey.get(key)!;
    // Unit disagreement is the root cause (it silently drops the odd-unit rows),
    // so surface it ahead of the field errors it would otherwise trigger (e.g. a
    // litres product left with no pack because its litres row went to a quantity
    // group, which would read as "Add at least one pack size").
    let error = unitConflict.has(key)
      ? "This product's rows disagree on Unit — use one unit (litres or quantity) per product."
      : validate(product);
    if (!error) {
      const lname = product.productName.toLowerCase();
      if (seenNames.has(lname)) {
        error = `The name "${product.productName}" is already used by another row (names must be unique across brands).`;
      } else {
        seenNames.add(lname);
      }
    }
    return { product, error };
  });
}
