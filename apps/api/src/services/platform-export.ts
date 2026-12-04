/**
 * Enterprise data export (Owner cockpit offboarding — the "hand their data back"
 * side of delete). Produces a single `.zip` containing:
 *   - `data.xlsx` — one sheet per NON-EMPTY tenant table the enterprise owns
 *     (all ~76 tables: customers, orders, invoices, collections, stock, tracking,
 *     users+roles, billing, …), so nothing they might later need is left out;
 *   - `files/<r2-key>` — every uploaded object (customer/delivery photos, task
 *     attachments, expenditure bills, payment proofs, sales-return proofs, and
 *     the subscription-invoice PDFs).
 *
 * Runs on the UNSCOPED owner client (control plane), so every query filters by
 * `enterprise_id` explicitly. Pure, DB-free orchestration lives in
 * `buildEnterpriseExport` (injected source) so it is unit-testable; the wiring in
 * `exportEnterprise` binds the real SQL + R2.
 */
import * as XLSX from "xlsx";
import { zipSync } from "fflate";
import type { SqlClient } from "../lib/db";
import { ApiError } from "../lib/errors";
import { ALL_TENANT_TABLES } from "./platform-admin";

type Row = Record<string, unknown>;

export interface ExportSource {
  /** All rows of one tenant table for this enterprise (already enterprise-scoped). */
  fetchRows: (table: string) => Promise<Row[]>;
  /** Every R2 object key the enterprise owns. */
  fileKeys: () => Promise<string[]>;
  /** The bytes behind one R2 key, or null if the object is gone. */
  fetchFile: (key: string) => Promise<Uint8Array | null>;
}

const EXCEL_SHEET_MAX = 31;

/** A valid, unique Excel sheet name: strip the forbidden chars, cap at 31, and
 *  disambiguate collisions caused by that cap. */
function sheetName(table: string, used: Set<string>): string {
  const base = table.replace(/[[\]:*?/\\]/g, "_").slice(0, EXCEL_SHEET_MAX) || "sheet";
  let name = base;
  let i = 1;
  while (used.has(name)) {
    const suffix = `_${i++}`;
    name = base.slice(0, EXCEL_SHEET_MAX - suffix.length) + suffix;
  }
  used.add(name);
  return name;
}

/** Flatten a cell to something a spreadsheet can show: ISO for dates, JSON for
 *  objects/arrays (jsonb columns), blank for null. */
function cellValue(v: unknown): unknown {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") return JSON.stringify(v);
  return v;
}

function cleanRow(r: Row): Row {
  const out: Row = {};
  for (const k of Object.keys(r)) out[k] = cellValue(r[k]);
  return out;
}

/** A safe relative path under `files/` — no leading slash, no `..` traversal. */
function safeFilePath(key: string): string {
  return key.replace(/\\/g, "/").replace(/\.\.+/g, "_").replace(/^\/+/, "");
}

export async function buildEnterpriseExport(
  src: ExportSource,
  opts: { fileNameBase: string; tables?: readonly string[] },
): Promise<{ bytes: Uint8Array; sheetCount: number; fileCount: number }> {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();
  let sheetCount = 0;
  for (const table of opts.tables ?? ALL_TENANT_TABLES) {
    const rows = await src.fetchRows(table);
    if (!rows.length) continue;
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(cleanRow)), sheetName(table, used));
    sheetCount++;
  }
  // SheetJS cannot write a book with zero sheets — keep it valid.
  if (sheetCount === 0) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["No data"]]), "export");

  const entries: Record<string, Uint8Array> = {
    "data.xlsx": new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer),
  };
  let fileCount = 0;
  for (const key of await src.fileKeys()) {
    const bytes = await src.fetchFile(key);
    if (!bytes) continue;
    entries[`files/${safeFilePath(key)}`] = bytes;
    fileCount++;
  }
  return { bytes: zipSync(entries), sheetCount, fileCount };
}

/** Minimal shape of the R2 bucket binding this export needs. */
interface R2Like {
  get: (key: string) => Promise<{ arrayBuffer: () => Promise<ArrayBuffer> } | null>;
}

export async function exportEnterprise(
  sql: SqlClient,
  id: string,
  r2: R2Like | undefined,
): Promise<{ bytes: Uint8Array; fileName: string; sheetCount: number; fileCount: number }> {
  const [ent] = (await sql`
    /* platform_export_load */
    select name from enterprises where id = ${id} limit 1
  `) as Array<{ name: string }>;
  if (!ent) throw new ApiError("NOT_FOUND", "Enterprise not found.", 404);

  const src: ExportSource = {
    fetchRows: async (table) =>
      (await sql`
        /* platform_export_rows */
        select * from ${sql.unsafe(table)} where enterprise_id = ${id}
      `) as Row[],
    fileKeys: async () => {
      const rows = (await sql`
        /* platform_export_file_keys */
        select k from (
          select file_key as k     from customer_photos  where enterprise_id = ${id}
          union all select file_key from delivery_photos  where enterprise_id = ${id}
          union all select file_key from task_attachments where enterprise_id = ${id}
          union all select bill_file_key from expenditures where enterprise_id = ${id}
          union all select file_url from payment_proofs    where enterprise_id = ${id}
          union all select proof_url from sales_returns     where enterprise_id = ${id}
          union all select r2_key   from subscription_invoices where enterprise_id = ${id}
        ) q
        where k is not null and k <> ''
      `) as Array<{ k: string }>;
      return rows.map((r) => r.k);
    },
    fetchFile: async (key) => {
      if (!r2) return null;
      const obj = await r2.get(key);
      return obj ? new Uint8Array(await obj.arrayBuffer()) : null;
    },
  };

  const slug =
    (ent.name ?? "enterprise").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "enterprise";
  const date = new Date().toISOString().slice(0, 10);
  const built = await buildEnterpriseExport(src, { fileNameBase: slug });
  return { ...built, fileName: `${slug}-export-${date}.zip` };
}
