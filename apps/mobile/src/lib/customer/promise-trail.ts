import { apiFetch } from "../api";

/** One visit since the last payment: date + the checkout note (or the order it
 *  placed, as a fallback so a row is never blank). */
export interface PromiseTrailVisit {
  id: string;
  visitDate: string | null;
  note: string | null;
  orderCode: string | null;
}

/** The anchoring collection (last payment) the trail counts from. */
export interface PromiseTrailAnchor {
  amount: number;
  mode: string;
  date: string | null;
}

export interface PromiseTrail {
  anchor: PromiseTrailAnchor | null;
  visits: PromiseTrailVisit[];
}

/** Online-only: the customer's "since last payment" promise trail. */
export function fetchPromiseTrail(customerId: string, token: string | null): Promise<PromiseTrail> {
  return apiFetch<PromiseTrail>(`/customers/${customerId}/promise-trail`, { token });
}

/** "2026-12-05" → "5 Dec"; empty/invalid → "—". Parsed at local midnight so the
 *  calendar day never shifts across time zones. With `withYear`, appends the
 *  year ("5 Dec 2026") — used for the last-payment anchor. */
export function formatTrailDate(ymd: string | null, withYear = false): string {
  if (!ymd) return "—";
  const d = new Date(`${ymd}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

/** What a visit row shows: the checkout note, else the linked order code, else a dash. */
export function visitLabel(v: PromiseTrailVisit): string {
  return v.note ?? v.orderCode ?? "—";
}

/** 5000 → "₹5,000" (Indian digit grouping, whole rupees). */
export function formatAmount(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

/** Payment mode to a display label: "upi" → "UPI", "cash" → "Cash", "" → "". */
export function formatMode(mode: string): string {
  const m = mode.trim();
  if (m === "") return "";
  if (m.toLowerCase() === "upi") return "UPI";
  return m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
}

/** The bottom start-marker line: "Last payment · ₹5,000 · Cash · 14 Nov" (mode omitted if blank). */
export function anchorLabel(a: PromiseTrailAnchor): string {
  const mode = formatMode(a.mode);
  const parts = ["Last payment", formatAmount(a.amount)];
  if (mode) parts.push(mode);
  parts.push(formatTrailDate(a.date, true));
  return parts.join(" · ");
}

/** Nothing to show: never paid AND no visits. */
export function isEmptyTrail(t: PromiseTrail | undefined | null): boolean {
  return !t || (t.anchor === null && t.visits.length === 0);
}
