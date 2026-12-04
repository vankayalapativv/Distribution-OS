/**
 * Subscription tax invoices (Owner cockpit → each enterprise's monthly charge).
 *
 * The platform issues one GST tax invoice per enterprise per billed month. The
 * owner uploads a ready-made PDF (stored in R2); we record it against the
 * `billing_charges` row it bills — one invoice per charge, enforced by the table's
 * UNIQUE(charge_id), so a re-upload REPLACES. The owner types nothing: the
 * taxable/GST/total split is derived from the charge amount + the enterprise's GST
 * rate, and the invoice date is the charge's month.
 *
 * Writes run on the owner (control-plane) client, so every query filters by
 * `enterprise_id` explicitly. Tenant reads (`*Mine`) run on the enterprise-scoped
 * client, where RLS confines them to the caller's own enterprise.
 */
import type { SqlClient } from "../lib/db";
import { ApiError } from "../lib/errors";

/**
 * Owner: create or replace the subscription-invoice record for one monthly charge
 * (the PDF is already stored at `r2Key`). Validates the charge belongs to the
 * enterprise (404 otherwise), then upserts on the charge's unique key so a
 * re-upload overwrites. Owner (unscoped) client.
 *
 * The GST split is computed in the upsert itself with Postgres `numeric` — never
 * JS float — so there is no floating-point drift (AGENTS.md: "do money math in
 * SQL numeric, not JS float"). `taxable = round(total / (1 + rate))` and
 * `gst = total − taxable`, so the two parts always sum back to the stored total.
 * The rate is `coalesce(enterprise_billing_config.gst_rate_bp, 1800)`: a MISSING
 * config falls back to 18%, but a config that explicitly sets 0 is honoured as a
 * genuine 0% rate (an earlier version wrongly forced 0 → 18%).
 */
export async function saveSubscriptionInvoice(
  sql: SqlClient,
  input: { enterpriseId: string; chargeId: string; r2Key: string; uploadedBy?: string | null },
): Promise<{ id: string; totalPaisa: number }> {
  const [charge] = (await sql`
    /* subinv_charge */
    select id from billing_charges
    where id = ${input.chargeId} and enterprise_id = ${input.enterpriseId}
    limit 1
  `) as Array<{ id: string }>;
  if (!charge) throw new ApiError("NOT_FOUND", "Billing charge not found for this enterprise.", 404);

  const [row] = (await sql`
    /* subinv_upsert */
    insert into subscription_invoices
      (enterprise_id, charge_id, invoice_date, taxable_paisa, gst_paisa, total_paisa, r2_key, uploaded_by)
    select bc.enterprise_id, bc.id, bc.period_start,
           round(bc.amount_paisa::numeric / (1 + rate.bp / 10000.0))::bigint,
           bc.amount_paisa - round(bc.amount_paisa::numeric / (1 + rate.bp / 10000.0))::bigint,
           bc.amount_paisa, ${input.r2Key}, ${input.uploadedBy ?? null}
    from billing_charges bc
    cross join lateral (
      select coalesce(
        (select gst_rate_bp from enterprise_billing_config where enterprise_id = bc.enterprise_id),
        1800)::numeric as bp
    ) rate
    where bc.id = ${input.chargeId} and bc.enterprise_id = ${input.enterpriseId}
    on conflict (charge_id) do update set
      r2_key = excluded.r2_key,
      invoice_date = excluded.invoice_date,
      taxable_paisa = excluded.taxable_paisa,
      gst_paisa = excluded.gst_paisa,
      total_paisa = excluded.total_paisa,
      uploaded_by = excluded.uploaded_by,
      uploaded_at = now()
    returning id, total_paisa as "totalPaisa"
  `) as Array<{ id: string; totalPaisa: number }>;
  return row;
}

/** Owner: the R2 key behind one enterprise's charge invoice (for streaming/replace). */
export async function getOwnerInvoiceKey(
  sql: SqlClient,
  enterpriseId: string,
  chargeId: string,
): Promise<string | null> {
  const [row] = (await sql`
    /* subinv_owner_key */
    select r2_key as "r2Key" from subscription_invoices
    where enterprise_id = ${enterpriseId} and charge_id = ${chargeId} limit 1
  `) as Array<{ r2Key: string }>;
  return row?.r2Key ?? null;
}

/** Tenant: the caller's own subscription invoices (RLS-scoped), joined to the
 *  charge for the billing period + status shown in the Billing section list. */
export async function listMySubscriptionInvoices(sql: SqlClient): Promise<unknown[]> {
  return sql`
    /* subinv_list_mine */
    select si.id,
           si.total_paisa as "totalPaisa", si.taxable_paisa as "taxablePaisa", si.gst_paisa as "gstPaisa",
           to_char(si.uploaded_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as "uploadedAt",
           to_char(bc.period_start, 'YYYY-MM-DD') as "periodStart",
           bc.status as "chargeStatus"
    from subscription_invoices si
    join billing_charges bc on bc.id = si.charge_id
    order by bc.period_start desc
  `;
}

/** Tenant: the R2 key for one of the caller's invoices (RLS confines it to their
 *  enterprise, so a foreign id simply returns null). */
export async function getMyInvoiceKey(sql: SqlClient, id: string): Promise<string | null> {
  const [row] = (await sql`
    /* subinv_my_key */
    select r2_key as "r2Key" from subscription_invoices where id = ${id} limit 1
  `) as Array<{ r2Key: string }>;
  return row?.r2Key ?? null;
}
