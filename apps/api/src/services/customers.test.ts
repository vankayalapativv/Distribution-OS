import { describe, expect, it } from "vitest";
import {
  createCustomer,
  getCustomerCreditStatus,
  listCustomerFilterOptions,
  listCustomers,
  listCustomersPaged,
  updateCustomer,
  updateCustomerSeFields,
  updateCustomerStatus,
} from "./customers";
import { makeSql } from "../test/sql-mock";

describe("getCustomerCreditStatus (per-customer overdue model)", () => {
  const base = (overdue: { invoiceOverdue?: boolean; openingOverdue?: boolean }, balance = "500") => ({
    get_customer_credit_days: [{ creditDays: 30 }],
    customer_net_ledger_balance: [{ ledgerBalance: balance }],
    customer_overdue_past_due: [{ invoiceOverdue: false, openingOverdue: false, ...overdue }],
  });

  it("blocks when the customer owes AND an invoice is past its due date", async () => {
    const out = await getCustomerCreditStatus(makeSql(base({ invoiceOverdue: true })), "c1");
    expect(out).toEqual({ creditBlocked: true, creditOverdueDays: 30, totalOutstanding: 500 });
  });

  it("blocks when an opening balance is past its as-of date", async () => {
    const out = await getCustomerCreditStatus(makeSql(base({ openingOverdue: true })), "c1");
    expect(out.creditBlocked).toBe(true);
  });

  it("does NOT block a SUPER_ADMIN, even when owing and past due (bypass)", async () => {
    const out = await getCustomerCreditStatus(makeSql(base({ invoiceOverdue: true })), "c1", { role: "SUPER_ADMIN" });
    expect(out.creditBlocked).toBe(false);
  });

  it("does NOT block when within terms (owes but nothing past due)", async () => {
    const out = await getCustomerCreditStatus(makeSql(base({})), "c1");
    expect(out.creditBlocked).toBe(false);
  });

  it("does NOT block when nothing is outstanding, even if something is past due", async () => {
    const out = await getCustomerCreditStatus(makeSql(base({ invoiceOverdue: true }, "0")), "c1");
    expect(out.creditBlocked).toBe(false);
  });

  it("surfaces the customer's own credit period as creditOverdueDays (no company grace)", async () => {
    const sql = makeSql({ ...base({}), get_customer_credit_days: [{ creditDays: 45 }] });
    expect((await getCustomerCreditStatus(sql, "c1")).creditOverdueDays).toBe(45);
  });

  // Regression guard: the overdue booleans are computed in SQL (mocked above), so
  // this pins the FULL production opening-overdue predicate at the query-text level.
  // It couples this offline test tightly to the real clause, so a semantic drift —
  // dropping the credit_days offset (the original bug), weakening the strict `>`,
  // removing the outstanding filter, or changing the IST cast — fails here, not just
  // a bare `+ credit_days` removal. (The DB test in customers-credit-db.test.ts then
  // proves the same predicate's runtime semantics against real Postgres.)
  it("pins the full opening-overdue predicate (outstanding filter + IST strict-> + credit_days offset)", async () => {
    const sql = makeSql({ ...base({}), get_customer_credit_days: [{ creditDays: 45 }] });
    await getCustomerCreditStatus(sql, "c1");
    const overdueCall = sql.calls.find((c) => c.tag === "customer_overdue_past_due");
    expect(overdueCall, "overdue query should run").toBeDefined();
    // Only openings that still owe are considered…
    expect(overdueCall!.text).toMatch(/ob\.outstanding_amount\s*>\s*0/);
    // …and overdue only once today (IST) is strictly past as_of_date + credit_days::int.
    expect(overdueCall!.text).toMatch(
      /\(now\(\) at time zone 'Asia\/Kolkata'\)::date\s*>\s*ob\.as_of_date\s*\+\s*\?\s*::int/,
    );
    // The bound value is the customer's own credit_days (45 here), not a constant.
    expect(overdueCall!.params).toContain(45);
  });
});

const CTX = { userId: "u1", role: "SUPER_ADMIN" as const };
const CROW = { id: "c1", customerCode: "CUST-0001", legalName: "Ravi Motors", status: "active" };

describe("listCustomers", () => {
  it("runs with default (omitted) filters", async () => {
    const sql = makeSql({ list_customers: [CROW] });
    const rows = await listCustomers(sql, CTX);
    expect(rows[0]).toMatchObject({ id: "c1" });
  });
});

describe("listCustomersPaged", () => {
  it("binds the city and sales-executive filters", async () => {
    const sql = makeSql({ list_customers_paged_count: [{ total: 1 }], list_customers_paged: [CROW] });
    const res = await listCustomersPaged(sql, CTX, { city: "Hyderabad", salesExecutiveId: "se-1", page: 1, pageSize: 20 });
    expect(res.total).toBe(1);
    const countCall = sql.calls.find((c) => c.tag === "list_customers_paged_count")!;
    expect(countCall.params).toEqual(expect.arrayContaining(["Hyderabad", "se-1"]));
  });
});

describe("listCustomerFilterOptions", () => {
  it("returns non-blank cities + the SE roster", async () => {
    const sql = makeSql({
      customer_cities: [{ city: "Hyderabad" }, { city: "" }],
      customer_sales_executives: [{ id: "se-1", name: "Asha" }],
    });
    const out = await listCustomerFilterOptions(sql, "se-1");
    expect(out.cities).toEqual(["Hyderabad"]);
    expect(out.salesExecutives).toEqual([{ id: "se-1", name: "Asha" }]);
  });
});

describe("updateCustomerSeFields", () => {
  it("checks a changed phone, updates, and maps the row", async () => {
    const sql = makeSql({
      customer_edit_baseline: [{ phoneNorm: "9999999999" }],
      check_duplicate_phone: [], // available
      update_customer_se_fields: [CROW],
    });
    const res = await updateCustomerSeFields(sql, CTX, "c1", { phone: "8888888888", addressCity: "Hyd" });
    expect(res).toMatchObject({ id: "c1" });
  });

  it("rejects an invalid phone and a duplicate phone", async () => {
    const short = makeSql({ customer_edit_baseline: [{ phoneNorm: "9999999999" }] });
    await expect(updateCustomerSeFields(short, CTX, "c1", { phone: "123" })).rejects.toMatchObject({ status: 422 });
    const dup = makeSql({
      customer_edit_baseline: [{ phoneNorm: "9999999999" }],
      check_duplicate_phone: [{ customerCode: "CUST-0002", legalName: "Other" }],
    });
    await expect(updateCustomerSeFields(dup, CTX, "c1", { phone: "8888888888" })).rejects.toMatchObject({ status: 409 });
  });

  it("maps a unique-violation from the update to a 409", async () => {
    const sql = makeSql({
      update_customer_se_fields: () => {
        throw new Error("duplicate key value violates unique constraint");
      },
    });
    await expect(updateCustomerSeFields(sql, CTX, "c1", { addressCity: "Hyd" })).rejects.toMatchObject({ status: 409 });
  });

  it("rethrows a non-unique update error", async () => {
    const sql = makeSql({
      update_customer_se_fields: () => {
        throw new Error("db boom");
      },
    });
    await expect(updateCustomerSeFields(sql, CTX, "c1", { addressCity: "Hyd" })).rejects.toThrow("db boom");
  });

  it("404s when no row is updated", async () => {
    const sql = makeSql({ update_customer_se_fields: [] });
    await expect(updateCustomerSeFields(sql, CTX, "c1", { addressCity: "Hyd" })).rejects.toMatchObject({ status: 404 });
  });

  it("rejects symbols / emoji in the address fields it can edit (422)", async () => {
    for (const over of [{ addressCity: "Hyderabad$" }, { addressState: "Telangana🛢️" }, { addressStreet: "12/A <b>" }]) {
      await expect(updateCustomerSeFields(makeSql(), CTX, "c1", over)).rejects.toMatchObject({ status: 422 });
    }
  });

  it("allows clean address edits with business punctuation", async () => {
    const sql = makeSql({ update_customer_se_fields: [CROW] });
    const res = await updateCustomerSeFields(sql, CTX, "c1", { addressStreet: "12/A, M.G. Road (Opp. Bank)" });
    expect(res).toMatchObject({ id: "c1" });
  });
});

const validInput = (over: Record<string, unknown> = {}) => ({
  legalName: "Ravi Motors",
  tradeName: null,
  customerName: null,
  customerType: "retail",
  segment: null,
  phone: "9876543210",
  alternativePhone: null,
  gstNumber: null,
  panNumber: null,
  aadharNumber: null,
  addressStreet: "Main Rd",
  addressCity: "Hyderabad",
  addressState: "Telangana",
  addressPincode: "500001",
  addressLandmark: null,
  email: null,
  customerGrade: null,
  creditLimit: 50000,
  creditDays: 30,
  salesExecutiveId: "se-1",
  ...over,
});

describe("createCustomer", () => {
  it("rejects an invalid customer type (422)", async () => {
    await expect(createCustomer(makeSql(), CTX, validInput({ customerType: "bogus" }) as never)).rejects.toMatchObject({ status: 422 });
  });

  it("requires the owner to be an active sales executive (422)", async () => {
    const sql = makeSql({ check_duplicate_phone: [], validate_owner_is_se: [] });
    await expect(createCustomer(sql, CTX, validInput() as never)).rejects.toMatchObject({ status: 422 });
  });

  it("rejects symbols / emoji in names & address (422)", async () => {
    // phone is checked before formats, so these all reach the format gate with a valid phone.
    for (const over of [
      { legalName: "Raj <script>" },
      { legalName: "Raj Motors 🛢️" },
      { tradeName: "Acme$" },
      { addressCity: "Hyderabad;" },
      { addressState: "Telangana{}" },
    ]) {
      await expect(createCustomer(makeSql(), CTX, validInput(over) as never)).rejects.toMatchObject({ status: 422 });
    }
  });

  it("rejects a malformed GST / PAN / email (422)", async () => {
    for (const over of [
      { gstNumber: "SHORT" },
      { gstNumber: "29ABCDE1234F1Z!" }, // symbol in the 15
      { panNumber: "AAA" },
      { panNumber: "ABCDE12345" }, // right length, wrong shape
      { email: "not-an-email" },
    ]) {
      await expect(createCustomer(makeSql(), CTX, validInput(over) as never)).rejects.toMatchObject({ status: 422 });
    }
  });

  it("accepts a well-formed GST/PAN/email and real-world punctuation in names", async () => {
    const sql = makeSql({
      check_duplicate_phone: [],
      validate_owner_is_se: [{ ok: 1 }],
      next_customer_code: [{ next_seq: 1 }],
      create_customer: [CROW],
    });
    const res = await createCustomer(
      sql,
      CTX,
      validInput({
        legalName: "A & B Traders Pvt. Ltd.",
        customerName: "O'Brien (Śrí)",
        addressStreet: "12/A, MG Road",
        gstNumber: "29abcde1234f1z5", // lower-case normalises & passes
        panNumber: "abcde1234f",
        email: "shop@example.com",
      }) as never,
    );
    expect(res).toMatchObject({ id: "c1" });
    // GST/PAN are stored canonical (upper-cased), not as the lower-case typed.
    const insert = sql.calls.find((c) => c.tag === "create_customer")!;
    expect(insert.params).toContain("29ABCDE1234F1Z5");
    expect(insert.params).toContain("ABCDE1234F");
  });

  it("recovers the winner on a concurrent client_uuid race, and rethrows other errors", async () => {
    let seen = 0;
    const sql = makeSql({
      get_customer_by_client_uuid: () => (seen++ === 0 ? [] : [CROW]),
      check_duplicate_phone: [],
      validate_owner_is_se: [{ ok: 1 }],
      next_customer_code: [{ next_seq: 1 }],
      create_customer: () => {
        throw Object.assign(new Error("dup"), { code: "23505", constraint: "customers_client_uuid_unique" });
      },
    });
    const res = await createCustomer(sql, CTX, validInput({ clientUuid: "u1" }) as never);
    expect(res).toMatchObject({ id: "c1" });

    const boom = makeSql({
      check_duplicate_phone: [],
      validate_owner_is_se: [{ ok: 1 }],
      next_customer_code: [{ next_seq: 1 }],
      create_customer: () => {
        throw new Error("db boom");
      },
    });
    await expect(createCustomer(boom, CTX, validInput() as never)).rejects.toThrow("db boom");
  });
});

describe("updateCustomer", () => {
  it("checks a changed phone and updates", async () => {
    const sql = makeSql({
      customer_edit_baseline: [{ phoneNorm: "9999999999" }],
      check_duplicate_phone: [],
      update_customer: [CROW],
    });
    expect(await updateCustomer(sql, CTX, "c1", { phone: "8888888888" } as never)).toMatchObject({ id: "c1" });
  });

  it("404s when the customer is missing", async () => {
    await expect(updateCustomer(makeSql({ update_customer: [] }), CTX, "c1", {} as never)).rejects.toMatchObject({ status: 404 });
  });

  it("lets a legacy non-conforming field through when the user didn't change it", async () => {
    // Stored GST + legal name are malformed (legacy data). The edit re-sends them
    // unchanged (same value) while editing only the city → must NOT 422; the
    // changed-field-only gate skips the untouched legacy fields.
    const sql = makeSql({
      customer_edit_baseline: [{ legalName: "Raj <old> Motors", gstNumber: "BADGST", phoneNorm: "9876543210" }],
      update_customer: [CROW],
    });
    const res = await updateCustomer(sql, CTX, "c1", {
      legalName: "Raj <old> Motors",
      gstNumber: "BADGST",
      addressCity: "Warangal",
    } as never);
    expect(res).toMatchObject({ id: "c1" });
  });

  it("still 422s when the user changes a field to an invalid value", async () => {
    const sql = makeSql({
      customer_edit_baseline: [{ gstNumber: "29ABCDE1234F1Z5", phoneNorm: "9876543210" }],
      update_customer: [CROW],
    });
    await expect(
      updateCustomer(sql, CTX, "c1", { gstNumber: "NOWBROKEN" } as never),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("normalizes GST/PAN to upper-case on store", async () => {
    const sql = makeSql({
      customer_edit_baseline: [{ phoneNorm: "9876543210" }],
      update_customer: [CROW],
    });
    await updateCustomer(sql, CTX, "c1", { gstNumber: "29abcde1234f1z5", panNumber: "abcde1234f" } as never);
    const call = sql.calls.find((c) => c.tag === "update_customer")!;
    expect(call.params).toContain("29ABCDE1234F1Z5");
    expect(call.params).toContain("ABCDE1234F");
  });
});

describe("updateCustomerStatus", () => {
  it("rejects an invalid status (422) and 404s a missing customer", async () => {
    await expect(updateCustomerStatus(makeSql(), CTX, "c1", "frozen")).rejects.toMatchObject({ status: 422 });
    await expect(updateCustomerStatus(makeSql({ update_customer_status: [] }), CTX, "c1", "inactive")).rejects.toMatchObject({ status: 404 });
  });

  it("updates and maps the row", async () => {
    const sql = makeSql({ update_customer_status: [CROW] });
    expect(await updateCustomerStatus(sql, CTX, "c1", "inactive")).toMatchObject({ id: "c1" });
  });
});
