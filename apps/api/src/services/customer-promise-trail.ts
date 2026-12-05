import type { SqlClient } from "../lib/db";

/**
 * "Since last payment" promise trail for one customer — the mobile SE customer
 * page. Anchors on the customer's most recent collection (payment) and returns
 * every visit SINCE it, newest-first, so a field rep sees the running trail of
 * unfulfilled payment promises ("Thursday payment sir") before talking to them.
 *
 * Visits by ANY user are included (the full promise trail, not just the viewer's).
 * Enterprise isolation is RLS; the route scopes a SALES_EXECUTIVE to their own
 * customers via `assertCustomerVisible`. Reuses the order-matched-to-visit-day
 * pattern from `getCustomerVisits` for the per-row order fallback.
 */

type Row = Record<string, unknown>;

const iso = (v: unknown): string | null => {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string") return v;
  return null;
};
const ymd = (v: unknown): string | null => {
  const s = iso(v);
  return s ? s.slice(0, 10) : null;
};
const text = (v: unknown): string | null =>
  typeof v === "string" && v.trim() !== "" ? v : null;

/** The anchoring collection (the last payment) the trail counts from. */
export interface PromiseTrailAnchor {
  amount: number;
  mode: string;
  date: string | null;
}

/** One visit since the last payment: its date, the checkout note, and — when the
 *  visit had no note but placed an order — that order's code, so no row is blank. */
export interface PromiseTrailVisit {
  id: string;
  visitDate: string | null;
  note: string | null;
  orderCode: string | null;
}

export interface PromiseTrail {
  /** The last collection, shown as the oldest "start" marker; null if never paid. */
  anchor: PromiseTrailAnchor | null;
  /** Visits strictly after the anchor date (all visits when never paid), newest-first. */
  visits: PromiseTrailVisit[];
}

export async function getCustomerPromiseTrail(
  sql: SqlClient,
  customerId: string,
): Promise<PromiseTrail> {
  const [col] = (await sql`
    /* promise_trail_anchor */
    select cl.collection_amount as "amount", cl.payment_mode as "mode", cl.collection_date as "date"
    from collections cl
    where cl.customer_id = ${customerId}::uuid
    order by cl.collection_date desc, cl.created_at desc
    limit 1
  `) as Row[];

  const anchorDate = col ? ymd(col.date) : null;

  const rows = (await sql`
    /* promise_trail_visits */
    select
      v.id,
      v.visit_date as "visitDate",
      v.no_outcome_reason as "note",
      (
        select o.order_code from orders o
        where o.customer_id = v.customer_id
          and o.sales_executive_id = v.executive_id
          and o.order_date = v.visit_date
        order by o.created_at
        limit 1
      ) as "orderCode"
    from visits v
    where v.customer_id = ${customerId}::uuid
      and (${anchorDate}::date is null or v.visit_date > ${anchorDate}::date)
    order by coalesce(v.check_in_time, v.visit_date::timestamptz) desc
  `) as Row[];

  return {
    anchor: col ? { amount: Number(col.amount) || 0, mode: String(col.mode ?? ""), date: anchorDate } : null,
    visits: rows.map((r) => ({
      id: String(r.id),
      visitDate: ymd(r.visitDate),
      note: text(r.note),
      orderCode: text(r.orderCode),
    })),
  };
}
