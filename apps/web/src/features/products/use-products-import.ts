"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest, errorMessage, type ActionConfig } from "@/lib/api-client";
import { readSheetRows } from "@/lib/xlsx-io";
import { MAX_IMPORT_PRODUCTS, parseProductsRows, type ProductReviewRow } from "./products-import";

interface BulkResult { created: number; errors: { row: number; message: string }[] }

/** State + actions for the bulk-import dialog: parse an uploaded sheet into review
 *  rows, then POST the error-free ones and fold the server's per-row errors back in. */
export function useProductsImport(actionConfig: ActionConfig, onClose: () => void) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<ProductReviewRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // Auto-close timer: set after a clean import so the success message shows briefly,
  // then the dialog closes back to the (refreshed) products list.
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearCloseTimer = () => { if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; } };
  useEffect(() => clearCloseTimer, []);

  const reset = () => { setRows([]); setFileName(""); setError(null); setDone(null); };
  const close = () => { clearCloseTimer(); reset(); onClose(); };

  const onFile = async (file: File) => {
    // Cancel any pending auto-close from a previous clean import — otherwise a
    // file chosen inside the 1.5s success window gets wiped when the stale timer fires.
    clearCloseTimer();
    setError(null); setDone(null); setFileName(file.name); setParsing(true);
    try {
      setRows(parseProductsRows(await readSheetRows(file)));
    } catch (e) {
      setRows([]); setError(errorMessage(e, "Could not read that file. Is it a valid .xlsx?"));
    } finally {
      setParsing(false);
    }
  };

  const ready = rows.filter((r) => !r.error);
  const confirm = async () => {
    if (ready.length > MAX_IMPORT_PRODUCTS) {
      setError(`Too many rows — import at most ${MAX_IMPORT_PRODUCTS} products per file. Split the rest into another upload.`);
      return;
    }
    setBusy(true); setError(null); setDone(null);
    try {
      const res = await apiRequest<BulkResult>(actionConfig, "POST", "/products/bulk", { products: ready.map((r) => r.product) });
      const byRow = new Map(res.errors.map((e) => [e.row, e.message]));
      ready.forEach((r, i) => { r.serverError = byRow.get(i + 1) ?? null; });
      setRows([...rows]);
      // Total skipped = rows the client never sent (client-validation errors) +
      // rows the server rejected. Counting only res.errors would undercount when
      // a row failed client-side (bad HSN, unit/name conflict, …).
      const skipped = (rows.length - ready.length) + res.errors.length;
      setDone(`Imported ${res.created} product${res.created === 1 ? "" : "s"}.${skipped ? ` ${skipped} row${skipped === 1 ? "" : "s"} skipped.` : ""}`);
      if (res.created > 0) {
        void qc.invalidateQueries({ queryKey: ["products"] });
        void qc.invalidateQueries({ queryKey: ["brands", "oils"] });
        // Clean import — EVERY row imported (none failed client validation, none
        // rejected by the server): flash the confirmation, then close to the list.
        // Any skipped row keeps the dialog open so the user can read what was skipped.
        if (skipped === 0) closeTimer.current = setTimeout(close, 1500);
      }
    } catch (e) {
      setError(errorMessage(e, "Import failed. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const errCount = rows.length - ready.length;
  const totalPacks = ready.reduce((s, r) => s + (r.product.unit === "litres" ? r.product.packs.length : 0), 0);

  return { rows, fileName, parsing, busy, error, done, ready, errCount, totalPacks, onFile, confirm, close };
}
