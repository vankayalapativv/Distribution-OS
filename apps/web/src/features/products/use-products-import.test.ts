import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const invalidateQueries = vi.fn();
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries }) }));
const apiRequest = vi.fn();
vi.mock("@/lib/api-client", () => ({
  apiRequest: (...a: unknown[]) => apiRequest(...a),
  errorMessage: (e: unknown, d: string) => (e instanceof Error ? e.message : d),
}));
const readSheetRows = vi.fn();
vi.mock("@/lib/xlsx-io", () => ({ readSheetRows: (...a: unknown[]) => readSheetRows(...a) }));
const parseProductsRows = vi.fn();
vi.mock("./products-import", () => ({ parseProductsRows: (...a: unknown[]) => parseProductsRows(...a), MAX_IMPORT_PRODUCTS: 500 }));

import { useProductsImport } from "./use-products-import";

const cfg = { apiBaseUrl: "", authToken: "" };
const prod = (over = {}) => ({ productName: "P", brand: "Fuchs", hsnCode: "27101980", unit: "litres", segments: ["Car"], packs: [{ packSize: 5 }], ...over });
const review = [
  { product: prod(), error: null as string | null },
  { product: prod({ productName: "Q", packs: [] }), error: "Add at least one pack size." },
  { product: prod({ productName: "R", unit: "quantity", packs: [] }), error: null },
];

afterEach(() => vi.clearAllMocks());

async function withRows(onClose = vi.fn()) {
  parseProductsRows.mockReturnValue(review);
  readSheetRows.mockResolvedValue([{ "Product Name": "P" }]);
  const h = renderHook(() => useProductsImport(cfg, onClose));
  await act(async () => { await h.result.current.onFile(new File(["x"], "p.xlsx")); });
  return h;
}

describe("useProductsImport", () => {
  it("parses a file into review rows and derives ready/errors/pack totals", async () => {
    const { result } = await withRows();
    expect(result.current.fileName).toBe("p.xlsx");
    expect(result.current.rows).toHaveLength(3);
    expect(result.current.ready).toHaveLength(2);      // the two error-free rows
    expect(result.current.errCount).toBe(1);
    expect(result.current.totalPacks).toBe(1);         // only the litres row's one pack
    expect(result.current.parsing).toBe(false);
  });

  it("surfaces a read error and clears rows", async () => {
    readSheetRows.mockRejectedValue(new Error("bad file"));
    const { result } = renderHook(() => useProductsImport(cfg, vi.fn()));
    await act(async () => { await result.current.onFile(new File(["x"], "p.xlsx")); });
    expect(result.current.error).toBe("bad file");
    expect(result.current.rows).toEqual([]);
  });

  it("imports the error-free rows, folds server errors back in, and invalidates", async () => {
    apiRequest.mockResolvedValue({ created: 1, errors: [{ row: 1, message: "first" }, { row: 2, message: "dup name" }] });
    const { result } = await withRows();
    await act(async () => { await result.current.confirm(); });
    expect(apiRequest).toHaveBeenCalledWith(cfg, "POST", "/products/bulk", { products: [expect.any(Object), expect.any(Object)] });
    // 3 skipped = 1 client-error row (never sent) + 2 server-rejected rows.
    expect(result.current.done).toBe("Imported 1 product. 3 rows skipped.");
    // server errors map onto the ready rows by 1-based index
    expect(result.current.ready[0].serverError).toBe("first");
    expect(result.current.ready[1].serverError).toBe("dup name");
    await waitFor(() => expect(invalidateQueries).toHaveBeenCalledTimes(2));
  });

  it("counts client-validation-error rows (never sent) in the skipped total", async () => {
    // Fixture: 2 ready rows + 1 client-error row; server rejects nothing.
    apiRequest.mockResolvedValue({ created: 2, errors: [] });
    const { result } = await withRows();
    await act(async () => { await result.current.confirm(); });
    expect(result.current.done).toBe("Imported 2 products. 1 row skipped."); // the client-error row counts
  });

  it("uses singular 'row' for a single skipped row", async () => {
    // 2 clean rows, server rejects one → exactly 1 skipped (no client-error rows).
    parseProductsRows.mockReturnValue([{ product: prod(), error: null }, { product: prod({ productName: "Q" }), error: null }]);
    readSheetRows.mockResolvedValue([{ "Product Name": "P" }]);
    apiRequest.mockResolvedValue({ created: 1, errors: [{ row: 2, message: "x" }] });
    const { result } = renderHook(() => useProductsImport(cfg, vi.fn()));
    await act(async () => { await result.current.onFile(new File(["x"], "p.xlsx")); });
    await act(async () => { await result.current.confirm(); });
    expect(result.current.done).toBe("Imported 1 product. 1 row skipped.");
  });

  it("auto-closes after a clean import (every row saved, nothing skipped)", async () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    parseProductsRows.mockReturnValue([
      { product: prod(), error: null },
      { product: prod({ productName: "R", unit: "quantity", packs: [] }), error: null },
    ]);
    readSheetRows.mockResolvedValue([{ "Product Name": "P" }]);
    apiRequest.mockResolvedValue({ created: 2, errors: [] });
    const { result } = renderHook(() => useProductsImport(cfg, onClose));
    await act(async () => { await result.current.onFile(new File(["x"], "p.xlsx")); });
    await act(async () => { await result.current.confirm(); });
    expect(result.current.done).toBe("Imported 2 products."); // message shows first
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(1500); }); // then auto-closes to the list
    expect(onClose).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("cancels a pending auto-close when a new file is chosen in the success window", async () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    parseProductsRows.mockReturnValue([{ product: prod(), error: null }]);
    readSheetRows.mockResolvedValue([{ "Product Name": "P" }]);
    apiRequest.mockResolvedValue({ created: 1, errors: [] });
    const { result } = renderHook(() => useProductsImport(cfg, onClose));
    await act(async () => { await result.current.onFile(new File(["x"], "p.xlsx")); });
    await act(async () => { await result.current.confirm(); }); // schedules close in 1500ms
    await act(async () => { vi.advanceTimersByTime(500); });     // partway through the window
    await act(async () => { await result.current.onFile(new File(["y"], "q.xlsx")); }); // new file
    await act(async () => { vi.advanceTimersByTime(2000); });    // old timer would have fired
    expect(onClose).not.toHaveBeenCalled();                      // but it was cancelled
    expect(result.current.fileName).toBe("q.xlsx");             // new file kept
    vi.useRealTimers();
  });

  it("stays open (no auto-close) when any row was skipped", async () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    apiRequest.mockResolvedValue({ created: 2, errors: [] }); // server clean, but a client-error row exists
    const { result } = await withRows(onClose); // review fixture has one r.error row
    await act(async () => { await result.current.confirm(); });
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(onClose).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("pluralises cleanly and skips invalidation when nothing was created", async () => {
    apiRequest.mockResolvedValue({ created: 0, errors: [] });
    const { result } = await withRows(); // fixture has 1 client-error row → 1 skipped
    await act(async () => { await result.current.confirm(); });
    expect(result.current.done).toBe("Imported 0 products. 1 row skipped.");
    expect(invalidateQueries).not.toHaveBeenCalled();
  });

  it("surfaces an import failure", async () => {
    apiRequest.mockRejectedValue(new Error("server down"));
    const { result } = await withRows();
    await act(async () => { await result.current.confirm(); });
    expect(result.current.error).toBe("server down");
    expect(result.current.busy).toBe(false);
  });

  it("blocks an over-cap import before any request, with a clear message", async () => {
    // 501 ready rows (> MAX_IMPORT_PRODUCTS of 500) — confirm() must short-circuit.
    parseProductsRows.mockReturnValue(Array.from({ length: 501 }, () => ({ product: prod(), error: null })));
    readSheetRows.mockResolvedValue([{ "Product Name": "P" }]);
    const { result } = renderHook(() => useProductsImport(cfg, vi.fn()));
    await act(async () => { await result.current.onFile(new File(["x"], "p.xlsx")); });
    await act(async () => { await result.current.confirm(); });
    expect(apiRequest).not.toHaveBeenCalled();
    expect(result.current.error).toMatch(/at most 500 products/i);
    expect(result.current.busy).toBe(false);
  });

  it("close() resets state and calls onClose", async () => {
    const onClose = vi.fn();
    const { result } = await withRows(onClose);
    act(() => result.current.close());
    expect(onClose).toHaveBeenCalled();
    expect(result.current.rows).toEqual([]);
    expect(result.current.fileName).toBe("");
  });
});
