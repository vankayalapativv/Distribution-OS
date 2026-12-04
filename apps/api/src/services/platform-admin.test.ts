import { describe, it, expect, vi } from "vitest";
import type { SqlClient } from "../lib/db";
import {
  approveEnterprise,
  archiveEnterprise,
  inclusiveFromBase,
  listEnterprises,
  listEnterpriseUsers,
  purgeEnterprise,
  rejectEnterprise,
  restoreEnterprise,
  setEnterpriseEnforcement,
  setEnterpriseStatus,
  updateEnterpriseDuesBands,
  updateEnterpriseFreePeriod,
  updateEnterpriseInvoiceSeries,
  updateEnterprisePricing,
  updateEnterpriseProfile,
  updateEnterpriseSettings,
  upsertEnterpriseGodowns,
} from "./platform-admin";
import { makeSql, calledTag } from "../test/sql-mock";

/** stubSql variant that also answers `sql.transaction([...])` (resolves the batch).
 *  The tagged-template calls built inside the array still advance the result cursor. */
function stubSqlTx(results: unknown[][]): SqlClient {
  let i = 0;
  const fn = (() => Promise.resolve(results[i++] ?? [])) as unknown as SqlClient & {
    transaction: (q: unknown[]) => Promise<unknown>;
  };
  (fn as unknown as { transaction: (q: unknown[]) => Promise<unknown> }).transaction = (q) => Promise.resolve(q);
  return fn;
}

/**
 * Capturing tagged-template stub: records each query's leading SQL comment (the
 * `/* tag *\/`) so a test can assert which statements ran, and returns canned
 * result sets in order like stubSql.
 */
function capturingSql(results: unknown[][]): { sql: SqlClient; tags: string[] } {
  const tags: string[] = [];
  let i = 0;
  const sql = ((strings: TemplateStringsArray) => {
    const m = /\/\*\s*([a-z0-9_]+)\s*\*\//i.exec(strings[0] ?? "");
    tags.push(m ? m[1] : "");
    return Promise.resolve(results[i++] ?? []);
  }) as unknown as SqlClient;
  return { sql, tags };
}

/**
 * Minimal tagged-template SqlClient stub: returns the next canned result set per
 * call, in order. updateEnterprisePricing (keep-existing-free path) issues four
 * queries — status SELECT, pricing UPDATE, the reprice-current-charge UPDATE, then
 * the final config SELECT — so pass `[statusRows, [], [], configRows]`.
 */
function stubSql(results: unknown[][]): SqlClient {
  let i = 0;
  return (() => Promise.resolve(results[i++] ?? [])) as unknown as SqlClient;
}

describe("updateEnterprisePricing", () => {
  const OK_STATUS = [{ status: "active" }];

  it("rejects an invalid model (422)", async () => {
    await expect(
      updateEnterprisePricing(stubSql([]), "owner-1", "ent-1", { model: "nope" as "flat", amountPaisa: 100 }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("rejects a non-positive amount (422)", async () => {
    await expect(
      updateEnterprisePricing(stubSql([]), "owner-1", "ent-1", { model: "per_seat", amountPaisa: 0 }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("404 when the enterprise does not exist", async () => {
    await expect(
      updateEnterprisePricing(stubSql([[]]), "owner-1", "ent-1", { model: "per_seat", amountPaisa: 100 }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("409 when the enterprise is not active (pending uses approve)", async () => {
    await expect(
      updateEnterprisePricing(stubSql([[{ status: "pending" }]]), "owner-1", "ent-1", {
        model: "per_seat",
        amountPaisa: 100,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("updates an active enterprise to a per-user price", async () => {
    const sql = stubSql([OK_STATUS, [], [], [{ model: "per_seat", unitAmountPaisa: 70800, flatAmountPaisa: null }]]);
    await expect(updateEnterprisePricing(sql, "owner-1", "ent-1", { model: "per_seat", amountPaisa: 70800 })).resolves.toEqual({
      model: "per_seat",
      unitAmountPaisa: 70800,
      flatAmountPaisa: null,
    });
  });

  it("switches an active enterprise to a flat price", async () => {
    const sql = stubSql([OK_STATUS, [], [], [{ model: "flat", unitAmountPaisa: null, flatAmountPaisa: 500000 }]]);
    await expect(updateEnterprisePricing(sql, "owner-1", "ent-1", { model: "flat", amountPaisa: 500000 })).resolves.toEqual({
      model: "flat",
      unitAmountPaisa: null,
      flatAmountPaisa: 500000,
    });
  });
});

describe("inclusiveFromBase", () => {
  it("adds 18% GST to a base and rounds (₹999 → ₹1,178.82)", () => {
    expect(inclusiveFromBase(99900, 1800)).toBe(117882);
  });
  it("clamps a negative base to 0", () => {
    expect(inclusiveFromBase(-500, 1800)).toBe(0);
  });
});

describe("updateEnterprisePricing re-prices the current charge (bug-2)", () => {
  it("runs the reprice UPDATE after the pricing write", async () => {
    const { sql, tags } = capturingSql([
      [{ status: "active", gstRateBp: 1800 }], // status/gst SELECT
      [], // platform_update_pricing_only
      [], // platform_reprice_current
      [{ model: "per_seat", unitAmountPaisa: 70800, flatAmountPaisa: null }], // final config SELECT
    ]);
    await updateEnterprisePricing(sql, "owner-1", "ent-1", { model: "per_seat", amountPaisa: 70800 });
    expect(tags).toContain("platform_update_pricing_only");
    expect(tags).toContain("platform_reprice_current");
    // the reprice must run after the config write
    expect(tags.indexOf("platform_reprice_current")).toBeGreaterThan(tags.indexOf("platform_update_pricing_only"));
  });
});

describe("setEnterpriseEnforcement", () => {
  it("404 when the enterprise does not exist", async () => {
    await expect(setEnterpriseEnforcement(stubSql([[]]), "owner-1", "ent-1", true)).rejects.toMatchObject({ status: 404 });
  });

  it("409 when the enterprise is not active", async () => {
    await expect(
      setEnterpriseEnforcement(stubSql([[{ status: "pending" }]]), "owner-1", "ent-1", true),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("turns enforcement on for an active enterprise", async () => {
    const sql = stubSql([[{ status: "active" }], [{ enforced: true }]]);
    await expect(setEnterpriseEnforcement(sql, "owner-1", "ent-1", true)).resolves.toEqual({ enforced: true });
  });

  it("turns enforcement off", async () => {
    const sql = stubSql([[{ status: "active" }], [{ enforced: false }]]);
    await expect(setEnterpriseEnforcement(sql, "owner-1", "ent-1", false)).resolves.toEqual({ enforced: false });
  });
});

describe("approveEnterprise", () => {
  it("rejects a bad model / non-positive base (422)", async () => {
    await expect(approveEnterprise(stubSqlTx([]), "o", "e", { model: "x" as "flat", amountPaisa: 100 })).rejects.toMatchObject({ status: 422 });
    await expect(approveEnterprise(stubSqlTx([]), "o", "e", { model: "flat", amountPaisa: 0 })).rejects.toMatchObject({ status: 422 });
  });
  it("404 when missing, 409 when already active", async () => {
    await expect(approveEnterprise(stubSqlTx([[]]), "o", "e", { model: "flat", amountPaisa: 100 })).rejects.toMatchObject({ status: 404 });
    await expect(approveEnterprise(stubSqlTx([[{ status: "active" }]]), "o", "e", { model: "flat", amountPaisa: 100 })).rejects.toMatchObject({ status: 409 });
  });
  it("approves a pending enterprise (writes config + seeds the month in one transaction)", async () => {
    // status SELECT, then the 3 transaction statements.
    const sql = stubSqlTx([[{ status: "pending" }], [], [], []]);
    await expect(approveEnterprise(sql, "owner-1", "ent-1", { model: "per_seat", amountPaisa: 70800, freeMonths: 1 })).resolves.toEqual({ status: "active" });
  });
});

describe("rejectEnterprise", () => {
  it("422 on a blank reason", async () => {
    await expect(rejectEnterprise(stubSql([]), "o", "e", "  ")).rejects.toMatchObject({ status: 422 });
  });
  it("404 when the enterprise does not exist", async () => {
    await expect(rejectEnterprise(stubSql([[]]), "o", "e", "needs GST")).rejects.toMatchObject({ status: 404 });
  });
  it("rejects with a reason", async () => {
    const sql = stubSql([[{ status: "pending" }], []]);
    await expect(rejectEnterprise(sql, "o", "e", "needs GST")).resolves.toEqual({ status: "rejected" });
  });
});

describe("setEnterpriseStatus", () => {
  it("404 when missing", async () => {
    await expect(setEnterpriseStatus(stubSql([[]]), "o", "e", "suspend")).rejects.toMatchObject({ status: 404 });
  });
  it("suspends an active enterprise; 409 if not active", async () => {
    await expect(setEnterpriseStatus(stubSql([[{ status: "active" }], []]), "o", "e", "suspend")).resolves.toEqual({ status: "suspended" });
    await expect(setEnterpriseStatus(stubSql([[{ status: "suspended" }]]), "o", "e", "suspend")).rejects.toMatchObject({ status: 409 });
  });
  it("reactivates a suspended enterprise; 409 if not suspended", async () => {
    await expect(setEnterpriseStatus(stubSql([[{ status: "suspended" }], []]), "o", "e", "reactivate")).resolves.toEqual({ status: "active" });
    await expect(setEnterpriseStatus(stubSql([[{ status: "active" }]]), "o", "e", "reactivate")).rejects.toMatchObject({ status: 409 });
  });
});

describe("updateEnterpriseProfile", () => {
  it("404 when missing", async () => {
    await expect(updateEnterpriseProfile(stubSql([[]]), "o", "e", { name: "X" })).rejects.toMatchObject({ status: 404 });
  });
  it("422 when name is explicitly blanked", async () => {
    await expect(updateEnterpriseProfile(stubSql([[{ id: "e" }]]), "o", "e", { name: "   " })).rejects.toMatchObject({ status: 422 });
  });
  it("updates only the provided fields", async () => {
    const sql = stubSql([[{ id: "e" }], []]);
    await expect(updateEnterpriseProfile(sql, "o", "e", { addressCity: "Warangal" })).resolves.toEqual({ updated: true });
  });
});

describe("updateEnterpriseFreePeriod", () => {
  it("404 when missing, 409 when not active", async () => {
    await expect(updateEnterpriseFreePeriod(stubSql([[]]), "o", "e", { freeMonths: 1 })).rejects.toMatchObject({ status: 404 });
    await expect(updateEnterpriseFreePeriod(stubSql([[{ status: "pending" }]]), "o", "e", { freeMonths: 1 })).rejects.toMatchObject({ status: 409 });
  });
  it("sets the free period and reprices (status SELECT, update, reprice, read-back)", async () => {
    const sql = stubSql([[{ status: "active" }], [], [], [{ freeForever: true, freeUntil: null }]]);
    await expect(updateEnterpriseFreePeriod(sql, "owner-1", "ent-1", { freeForever: true })).resolves.toEqual({ freeForever: true, freeUntil: null });
  });
});

describe("updateEnterpriseSettings", () => {
  it("404 when missing", async () => {
    await expect(updateEnterpriseSettings(stubSql([[]]), "o", "e", { company_bank_name: "X" })).rejects.toMatchObject({ status: 404 });
  });
  it("drops unknown keys (no write when nothing is whitelisted)", async () => {
    // Only the existence SELECT runs; no insert needed.
    await expect(updateEnterpriseSettings(stubSql([[{ id: "e" }]]), "o", "e", { bogus: "x" })).resolves.toEqual({ updated: true });
  });
  it("upserts whitelisted settings", async () => {
    const sql = stubSql([[{ id: "e" }], []]);
    await expect(updateEnterpriseSettings(sql, "o", "e", { company_bank_name: "HDFC", bogus: "nope" })).resolves.toEqual({ updated: true });
  });
});

describe("updateEnterpriseInvoiceSeries", () => {
  it("422 on blank prefix / financial year", async () => {
    await expect(updateEnterpriseInvoiceSeries(stubSql([]), "o", "e", { prefix: "", finYear: "2026-27" })).rejects.toMatchObject({ status: 422 });
  });
  it("404 when the enterprise or series is missing", async () => {
    await expect(updateEnterpriseInvoiceSeries(stubSql([[]]), "o", "e", { prefix: "INV", finYear: "2026-27" })).rejects.toMatchObject({ status: 404 });
    await expect(updateEnterpriseInvoiceSeries(stubSql([[{ id: "e" }], []]), "o", "e", { prefix: "INV", finYear: "2026-27" })).rejects.toMatchObject({ status: 404 });
  });
  it("updates prefix + financial year", async () => {
    const sql = stubSql([[{ id: "e" }], [{ id: "s" }]]);
    await expect(updateEnterpriseInvoiceSeries(sql, "o", "e", { prefix: "INV", finYear: "2026-27" })).resolves.toEqual({ updated: true });
  });
});

describe("upsertEnterpriseGodowns", () => {
  it("404 when missing", async () => {
    await expect(upsertEnterpriseGodowns(stubSqlTx([[]]), "o", "e", [])).rejects.toMatchObject({ status: 404 });
  });
  it("422 when a godown lacks name/state/state code", async () => {
    await expect(upsertEnterpriseGodowns(stubSqlTx([[{ id: "e" }]]), "o", "e", [{ name: "", state: "TG", stateCode: "36" }])).rejects.toMatchObject({ status: 422 });
  });
  it("edits an existing godown and adds a new one", async () => {
    // existence SELECT, then the two statements built for the transaction.
    const sql = stubSqlTx([[{ id: "e" }], [], []]);
    await expect(
      upsertEnterpriseGodowns(sql, "o", "e", [
        { id: "g1", name: "Main", state: "Telangana", stateCode: "36" },
        { name: "New Depot", state: "Andhra Pradesh", stateCode: "37" },
      ]),
    ).resolves.toEqual({ updated: true });
  });
});

describe("updateEnterpriseDuesBands", () => {
  it("404 when missing", async () => {
    await expect(updateEnterpriseDuesBands(stubSqlTx([[]]), "o", "e", [])).rejects.toMatchObject({ status: 404 });
  });
  it("422 unless exactly 4 bands", async () => {
    await expect(updateEnterpriseDuesBands(stubSqlTx([[{ id: "e" }]]), "o", "e", [{ fromDays: 0, toDays: 30, label: "A" }])).rejects.toMatchObject({ status: 422 });
  });
  it("updates all 4 bands", async () => {
    const sql = stubSqlTx([[{ id: "e" }], [], [], [], []]);
    const bands = [
      { fromDays: 0, toDays: 30, label: "0–30" },
      { fromDays: 30, toDays: 45, label: "30–45" },
      { fromDays: 45, toDays: 60, label: "45–60" },
      { fromDays: 60, toDays: null, label: "60+" },
    ];
    await expect(updateEnterpriseDuesBands(sql, "o", "e", bands)).resolves.toEqual({ updated: true });
  });
});

describe("listEnterprises", () => {
  it("passes a comma-separated status set as an array param (archived view)", async () => {
    const sql = makeSql({ platform_list_enterprises: [{ id: "e1" }] });
    await expect(listEnterprises(sql, { status: "archived, purged" })).resolves.toEqual([{ id: "e1" }]);
    const call = sql.calls.find((c) => c.tag === "platform_list_enterprises")!;
    // hasFilter=true, then the status array [archived, purged].
    expect(call.params).toContainEqual(["archived", "purged"]);
    expect(call.params).toContain(true);
  });

  it("applies no status filter when status is empty", async () => {
    const sql = makeSql({ platform_list_enterprises: [] });
    await listEnterprises(sql, {});
    const call = sql.calls.find((c) => c.tag === "platform_list_enterprises")!;
    expect(call.params).toContain(false); // hasFilter=false
  });
});

describe("archiveEnterprise", () => {
  it("404s when the enterprise is missing", async () => {
    await expect(archiveEnterprise(makeSql({ platform_archive_load: [] }), "o", "e")).rejects.toMatchObject({ status: 404 });
  });

  it("409s when the enterprise is not active or suspended", async () => {
    const sql = makeSql({ platform_archive_load: [{ status: "pending" }] });
    await expect(archiveEnterprise(sql, "o", "e")).rejects.toMatchObject({ status: 409 });
    expect(calledTag(sql, "platform_archive")).toBe(false);
  });

  it("archives an active enterprise", async () => {
    const sql = makeSql({ platform_archive_load: [{ status: "active" }], platform_archive: [] });
    await expect(archiveEnterprise(sql, "o", "e")).resolves.toEqual({ status: "archived" });
    expect(calledTag(sql, "platform_archive")).toBe(true);
  });

  it("archives a suspended enterprise too", async () => {
    const sql = makeSql({ platform_archive_load: [{ status: "suspended" }], platform_archive: [] });
    await expect(archiveEnterprise(sql, "o", "e")).resolves.toEqual({ status: "archived" });
  });
});

describe("restoreEnterprise", () => {
  it("404s when the enterprise is missing", async () => {
    await expect(restoreEnterprise(makeSql({ platform_restore_load: [] }), "o", "e")).rejects.toMatchObject({ status: 404 });
  });

  it("409s when the enterprise is not archived (e.g. active, or already purged)", async () => {
    for (const status of ["active", "purged", "suspended"]) {
      const sql = makeSql({ platform_restore_load: [{ status }] });
      await expect(restoreEnterprise(sql, "o", "e")).rejects.toMatchObject({ status: 409 });
      expect(calledTag(sql, "platform_restore")).toBe(false);
    }
  });

  it("restores an archived enterprise to active", async () => {
    const sql = makeSql({ platform_restore_load: [{ status: "archived" }], platform_restore: [] });
    await expect(restoreEnterprise(sql, "o", "e")).resolves.toEqual({ status: "active" });
    expect(calledTag(sql, "platform_restore")).toBe(true);
  });
});

describe("listEnterpriseUsers", () => {
  it("returns the enterprise's users (with roles) via the tagged query", async () => {
    const rows = [
      { id: "u1", name: "Asha", email: "asha@x.in", phone: "9", status: "active", createdAt: "2026-01-01", roles: ["MANAGER"] },
    ];
    const sql = makeSql({ platform_enterprise_users: rows });
    await expect(listEnterpriseUsers(sql, "e1")).resolves.toEqual(rows);
    expect(calledTag(sql, "platform_enterprise_users")).toBe(true);
  });
});

describe("purgeEnterprise", () => {
  const effects = () => ({
    deleteR2Keys: vi.fn().mockResolvedValue(undefined),
    deleteAuthUsers: vi.fn().mockResolvedValue(undefined),
  });

  it("404s when the enterprise is missing", async () => {
    const sql = makeSql({ platform_purge_load: [] });
    await expect(purgeEnterprise(sql, "o", "e", "Acme", effects())).rejects.toMatchObject({ status: 404 });
  });

  it("409s when the enterprise is not archived (must archive before purge)", async () => {
    for (const status of ["active", "suspended", "pending", "purged"]) {
      const sql = makeSql({ platform_purge_load: [{ name: "Acme", status }] });
      const fx = effects();
      await expect(purgeEnterprise(sql, "o", "e", "Acme", fx)).rejects.toMatchObject({ status: 409 });
      expect(calledTag(sql, "platform_purge_del")).toBe(false);
      expect(fx.deleteR2Keys).not.toHaveBeenCalled();
      expect(fx.deleteAuthUsers).not.toHaveBeenCalled();
    }
  });

  it("422s and destroys NOTHING when the typed name does not match exactly", async () => {
    const sql = makeSql({ platform_purge_load: [{ name: "Acme Oils", status: "archived" }] });
    const fx = effects();
    await expect(purgeEnterprise(sql, "o", "e", "acme oils", fx)).rejects.toMatchObject({ status: 422 });
    expect(calledTag(sql, "platform_purge_del")).toBe(false);
    expect(calledTag(sql, "platform_purge_tombstone")).toBe(false);
    expect(fx.deleteR2Keys).not.toHaveBeenCalled();
    expect(fx.deleteAuthUsers).not.toHaveBeenCalled();
  });

  it("purges an archived enterprise: deletes R2 + auth, wipes rows, writes the tombstone", async () => {
    const sql = makeSql({
      platform_purge_load: [{ name: "Acme Oils", status: "archived" }],
      platform_purge_r2_keys: [{ k: "customers/1/a.jpg" }, { k: "tasks/2/b.pdf" }],
      platform_purge_logins: [{ loginId: "ext_1" }, { loginId: "ext_2" }],
      platform_purge_del: [],
      platform_purge_tombstone: [],
    });
    const fx = effects();
    // Leading/trailing whitespace on the typed name is tolerated (exact otherwise).
    const result = await purgeEnterprise(sql, "o", "e", "  Acme Oils  ", fx);
    expect(fx.deleteR2Keys).toHaveBeenCalledWith(["customers/1/a.jpg", "tasks/2/b.pdf"]);
    expect(fx.deleteAuthUsers).toHaveBeenCalledWith(["ext_1", "ext_2"]);
    expect(calledTag(sql, "platform_purge_del")).toBe(true);
    expect(calledTag(sql, "platform_purge_tombstone")).toBe(true);
    expect(result).toMatchObject({
      status: "purged",
      r2Deleted: 2,
      authDeleted: 2,
      purgedLoginIds: ["ext_1", "ext_2"],
    });
    expect(result.tablesPurged).toBeGreaterThan(60);
  });

  it("skips the external-delete calls when there are no R2 keys or logins", async () => {
    const sql = makeSql({
      platform_purge_load: [{ name: "Acme", status: "archived" }],
      platform_purge_r2_keys: [],
      platform_purge_logins: [],
      platform_purge_del: [],
      platform_purge_tombstone: [],
    });
    const fx = effects();
    const result = await purgeEnterprise(sql, "o", "e", "Acme", fx);
    expect(fx.deleteR2Keys).not.toHaveBeenCalled();
    expect(fx.deleteAuthUsers).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "purged", r2Deleted: 0, authDeleted: 0 });
  });
});
