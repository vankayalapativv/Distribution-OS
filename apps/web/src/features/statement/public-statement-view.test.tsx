import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PublicStatementView } from "./public-statement-view";
import type { PublicStatement } from "./statement-types";

const base: PublicStatement = {
  company: {
    legalName: "Distribution OS",
    gstin: "36ABCDE1234F1Z5",
    addressLine1: "12-3-45, MG Road",
    addressLine2: "",
    city: "Hyderabad",
    state: "Telangana",
    pincode: "500001",
    phone: "7989280193",
  },
  customer: { name: "Sri Venkateswara Auto Spares", city: "Secunderabad" },
  asOf: "2026-10-05T06:00:00.000Z",
  totalOutstanding: 8500,
  paymentsUnderVerification: 5000,
  ageing: { "0_30": 8500, "30_45": 0, "45_60": 0, "60_plus": 0 },
  ledger: {
    from: "2026-04-05",
    to: "2026-10-05",
    openingBalance: 0,
    rows: [
      { date: "2026-09-21", type: "Sale", vchNo: "INV-CUST001", narration: "Sales", debit: 8500, credit: null, balance: 8500, paidOff: false, partiallyPaid: false, payoffDays: 14 },
      { date: "2026-10-03", type: "Rcpt", vchNo: null, narration: "UPI", debit: null, credit: 5000, balance: 3500 },
    ],
    totals: { debit: 8500, credit: 5000, closingBalance: 3500 },
  },
};

describe("PublicStatementView", () => {
  it("renders the letterhead, heading and ageing tiles once", () => {
    render(<PublicStatementView data={base} />);
    expect(screen.getByText("Distribution OS")).toBeInTheDocument();
    expect(screen.getByText("Ph: 7989280193")).toBeInTheDocument();
    expect(screen.getByText("GSTIN: 36ABCDE1234F1Z5")).toBeInTheDocument();
    expect(screen.getByText("Statement of account")).toBeInTheDocument();
    expect(screen.getByText("Sri Venkateswara Auto Spares")).toBeInTheDocument();
    expect(screen.getByText("Secunderabad")).toBeInTheDocument();
    expect(screen.getByText("0–30 DAYS")).toBeInTheDocument();
    expect(screen.getByText("61+ DAYS")).toBeInTheDocument();
  });

  it("renders the desktop table columns and both-layout ledger content", () => {
    render(<PublicStatementView data={base} />);
    // Table-only headers.
    expect(screen.getByText("Vch / Invoice No.")).toBeInTheDocument();
    expect(screen.getByText("Debit")).toBeInTheDocument();
    expect(screen.getByText("Credit")).toBeInTheDocument();
    expect(screen.getByText("Paid off")).toBeInTheDocument();
    // Row content appears in BOTH the table and the mobile card.
    expect(screen.getAllByText("Invoice").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Payment received (UPI)").length).toBeGreaterThan(0);
    expect(screen.getAllByText("8,500.00 Dr").length).toBeGreaterThan(0);
    expect(screen.getAllByText("14 days · Unpaid").length).toBeGreaterThan(0);
    // The signed delta is a mobile-only element (desktop uses Debit/Credit columns).
    expect(screen.getByText("+ ₹8,500.00")).toBeInTheDocument();
    // Opening + closing rows (mobile labels; desktop differs/duplicates).
    expect(screen.getByText("Opening balance")).toBeInTheDocument();
    expect(screen.getAllByText("Closing (Debit) balance").length).toBeGreaterThan(0);
  });

  it("shows a single 'Total outstanding' line (BDMS-style, no reconciling block)", () => {
    render(<PublicStatementView data={base} />);
    expect(screen.getByText("Total outstanding")).toBeInTheDocument();
    // = data.totalOutstanding (also appears in the 0–30 ageing tile here).
    expect(screen.getAllByText("₹8,500.00").length).toBeGreaterThan(0);
    // No under-verification reconciliation UI (BDMS has no such concept).
    expect(screen.queryByText("Net balance")).not.toBeInTheDocument();
    expect(screen.queryByText(/payments under verification/)).not.toBeInTheDocument();
    expect(screen.queryByText("Total outstanding (as billed)")).not.toBeInTheDocument();
  });

  it("shows paid invoices with just 'N days' (no status word)", () => {
    render(
      <PublicStatementView
        data={{
          ...base,
          paymentsUnderVerification: 0,
          ledger: {
            ...base.ledger,
            rows: [
              { date: "2026-06-13", type: "Sale", vchNo: "BAL/0112", narration: "Sales", debit: 7180, credit: null, balance: 7180, paidOff: true, payoffDays: 6 },
            ],
            totals: { debit: 7180, credit: 0, closingBalance: 0 },
          },
        }}
      />,
    );
    expect(screen.getAllByText("6 days").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Unpaid|Partially paid/)).not.toBeInTheDocument();
  });
});
