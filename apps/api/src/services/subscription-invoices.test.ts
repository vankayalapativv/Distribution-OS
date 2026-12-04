import { describe, it, expect } from "vitest";
import { makeSql, calledTag } from "../test/sql-mock";
import {
  saveSubscriptionInvoice,
  getOwnerInvoiceKey,
  listMySubscriptionInvoices,
  getMyInvoiceKey,
} from "./subscription-invoices";

describe("saveSubscriptionInvoice", () => {
  const base = { enterpriseId: "e1", chargeId: "c1", r2Key: "subscription-invoices/e1/c1.pdf" };

  it("404s when the charge does not belong to the enterprise", async () => {
    const sql = makeSql({ subinv_charge: [] });
    await expect(saveSubscriptionInvoice(sql, base)).rejects.toMatchObject({ status: 404 });
  });

  it("upserts (replace by charge) and returns the row when the charge exists", async () => {
    // The GST split is computed inside the upsert (SQL numeric), so the row's
    // amounts come back from the DB — the mock just echoes id + total here.
    const sql = makeSql({
      subinv_charge: [{ id: "c1" }],
      subinv_upsert: [{ id: "si1", totalPaisa: 117882 }],
    });
    const out = await saveSubscriptionInvoice(sql, base);
    expect(out).toMatchObject({ id: "si1", totalPaisa: 117882 });
    expect(calledTag(sql, "subinv_upsert")).toBe(true);
    // The r2 key + enterprise/charge ids are the only JS-supplied params; the
    // amounts are derived in SQL, never passed in from JS.
    const upsert = sql.calls.find((c) => c.tag === "subinv_upsert")!;
    expect(upsert.params).toContain(base.r2Key);
    expect(upsert.params).toContain("c1");
  });
});

describe("tenant + owner reads", () => {
  it("lists the caller's invoices (RLS-scoped) joined to the charge period", async () => {
    const sql = makeSql({ subinv_list_mine: [{ id: "si1", totalPaisa: 117882, periodStart: "2026-11-01" }] });
    const rows = await listMySubscriptionInvoices(sql);
    expect(rows).toHaveLength(1);
    expect(calledTag(sql, "subinv_list_mine")).toBe(true);
  });

  it("returns the R2 key for a tenant invoice, or null when absent", async () => {
    expect(await getMyInvoiceKey(makeSql({ subinv_my_key: [{ r2Key: "k" }] }), "si1")).toBe("k");
    expect(await getMyInvoiceKey(makeSql({ subinv_my_key: [] }), "x")).toBeNull();
  });

  it("owner key lookup returns the key, or null when absent", async () => {
    expect(await getOwnerInvoiceKey(makeSql({ subinv_owner_key: [{ r2Key: "k" }] }), "e1", "c1")).toBe("k");
    expect(await getOwnerInvoiceKey(makeSql({ subinv_owner_key: [] }), "e1", "c1")).toBeNull();
  });
});
