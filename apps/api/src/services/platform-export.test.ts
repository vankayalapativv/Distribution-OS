import { describe, it, expect, vi } from "vitest";
import * as XLSX from "xlsx";
import { unzipSync } from "fflate";
import { buildEnterpriseExport, exportEnterprise } from "./platform-export";
import { makeSql } from "../test/sql-mock";

/** Parse the produced zip → { sheet names, file paths, a decoded sheet-0 cell }. */
function inspect(bytes: Uint8Array) {
  const unzipped = unzipSync(bytes);
  const paths = Object.keys(unzipped);
  const wb = XLSX.read(unzipped["data.xlsx"], { type: "array" });
  return { paths, sheetNames: wb.SheetNames, wb };
}

describe("buildEnterpriseExport", () => {
  it("writes one sheet per NON-EMPTY table, skips empties, and bundles R2 files", async () => {
    const rowsByTable: Record<string, Array<Record<string, unknown>>> = {
      customers: [{ id: "c1", name: "Asha Motors", meta: { tier: "gold" } }],
      orders: [{ id: "o1", total: 500 }],
      visits: [], // empty → no sheet
    };
    const src = {
      fetchRows: vi.fn(async (t: string) => rowsByTable[t] ?? []),
      fileKeys: vi.fn(async () => ["customers/c1/photo.jpg", "missing/x.pdf"]),
      fetchFile: vi.fn(async (k: string) => (k === "missing/x.pdf" ? null : new Uint8Array([1, 2, 3]))),
    };
    const out = await buildEnterpriseExport(src, { fileNameBase: "asha" });

    expect(out.sheetCount).toBe(2);
    expect(out.fileCount).toBe(1); // the missing file is skipped
    const { paths, sheetNames, wb } = inspect(out.bytes);
    expect(sheetNames.sort()).toEqual(["customers", "orders"]);
    expect(paths).toContain("data.xlsx");
    expect(paths).toContain("files/customers/c1/photo.jpg");
    expect(paths).not.toContain("files/missing/x.pdf");
    // Object-valued cells are JSON-stringified (not "[object Object]").
    const ws = wb.Sheets["customers"];
    const json = XLSX.utils.sheet_to_json(ws) as Array<Record<string, unknown>>;
    expect(json[0].meta).toBe('{"tier":"gold"}');
  });

  it("still produces a valid one-sheet workbook when the enterprise has no data", async () => {
    const src = {
      fetchRows: vi.fn(async () => []),
      fileKeys: vi.fn(async () => []),
      fetchFile: vi.fn(async () => null),
    };
    const out = await buildEnterpriseExport(src, { fileNameBase: "empty" });
    expect(out.sheetCount).toBe(0);
    expect(out.fileCount).toBe(0);
    const { sheetNames, paths } = inspect(out.bytes);
    expect(sheetNames.length).toBe(1); // placeholder sheet keeps the xlsx valid
    expect(paths).toEqual(["data.xlsx"]);
  });

  it("truncates and de-duplicates sheet names to Excel's 31-char limit", async () => {
    const long = "a".repeat(40);
    const src = {
      fetchRows: vi.fn(async (t: string) => (t === long ? [{ x: 1 }] : [])),
      fileKeys: vi.fn(async () => []),
      fetchFile: vi.fn(async () => null),
    };
    // Monkey-patch the table list via a wrapper that feeds two over-long names.
    const out = await buildEnterpriseExport(
      { ...src, fetchRows: vi.fn(async () => [{ x: 1 }]) },
      { fileNameBase: "x", tables: [long, long + "b"] },
    );
    const { sheetNames } = inspect(out.bytes);
    for (const n of sheetNames) expect(n.length).toBeLessThanOrEqual(31);
    expect(new Set(sheetNames).size).toBe(sheetNames.length); // unique
  });
});

describe("exportEnterprise", () => {
  it("404s when the enterprise does not exist", async () => {
    const sql = makeSql({ platform_export_load: [] });
    await expect(exportEnterprise(sql, "e", undefined)).rejects.toMatchObject({ status: 404 });
  });
});
