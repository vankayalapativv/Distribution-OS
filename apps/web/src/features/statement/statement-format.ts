import { formatDate } from "@/lib/format";
import type { StatementLedgerRow } from "./statement-types";

/** "7,180.00" — Indian grouping, always 2 decimals, no symbol. */
export function money2(n: number): string {
  return Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "₹7,180.00" — money2 with the rupee sign. */
export function rupee2(n: number): string {
  return `₹${money2(n)}`;
}

/** Running balance: "44,180.00 Dr" / "1,200.00 Cr"; exactly zero → "0.00". */
export function balanceLabel(n: number): string {
  if (Math.abs(n) < 0.005) return "0.00";
  return `${money2(n)} ${n > 0 ? "Dr" : "Cr"}`;
}

/** The transaction title: "Invoice" / "Payment received (UPI)" / "Sales Return". */
export function rowTitle(row: StatementLedgerRow): string {
  if (row.type === "Sale_re" || row.narration === "Sales_return") return "Sales Return";
  if (row.type === "Rcpt") return `Payment received (${row.narration || "Payment"})`;
  if (row.narration === "Opening Balance") return "Opening Balance";
  return "Invoice";
}

/** The signed movement under the balance (mobile): "+ ₹x" (debit, green) or "− ₹x" (credit, muted). */
export function deltaParts(row: StatementLedgerRow): { text: string; className: string } | null {
  if (row.debit && row.debit > 0) {
    return { text: `+ ${rupee2(row.debit)}`, className: "text-emerald-600 dark:text-emerald-400" };
  }
  if (row.credit && row.credit > 0) {
    return { text: `− ${rupee2(row.credit)}`, className: "text-muted-foreground" };
  }
  return null;
}

/** The "N days · Unpaid/Partially paid" status for invoice rows, or null. */
export function daysLine(row: StatementLedgerRow): { text: string; className: string } | null {
  if (row.type !== "Sale" || row.narration === "Opening Balance" || row.payoffDays == null) return null;
  const days = `${row.payoffDays} day${row.payoffDays === 1 ? "" : "s"}`;
  if (row.paidOff) return { text: days, className: "text-muted-foreground" };
  const status = row.partiallyPaid ? "Partially paid" : "Unpaid";
  return { text: `${days} · ${status}`, className: "text-red-600 dark:text-red-400" };
}

/** "29 Nov 2026, 8:25 pm" (IST) — the "As on" timestamp (comma, no leading-zero hour). */
export function asOnLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const time = d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
  return `${formatDate(d)}, ${time}`;
}

/** Colored ageing tiles, matching the BDMS 0–30 / 31–45 / 46–60 / 61+ buckets. */
export const AGEING_CELLS = [
  { key: "0_30", label: "0–30 DAYS", tile: "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40" },
  { key: "30_45", label: "31–45 DAYS", tile: "border-yellow-200 bg-yellow-50 dark:border-yellow-900 dark:bg-yellow-950/40" },
  { key: "45_60", label: "46–60 DAYS", tile: "border-orange-200 bg-orange-50 dark:border-orange-900 dark:bg-orange-950/40" },
  { key: "60_plus", label: "61+ DAYS", tile: "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40" },
] as const;
