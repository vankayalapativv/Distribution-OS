"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiDownload, apiGet, apiRequest, errorMessage, type ActionConfig } from "@/lib/api-client";
import { withQueryClient } from "@/components/data-table/query-provider";
import { refreshBadges } from "@/features/shell/badge-refresh";
import { rupeesExact } from "@/lib/format";

interface SubscriptionInvoice {
  id: string;
  totalPaisa: number;
  taxablePaisa: number;
  gstPaisa: number;
  uploadedAt: string; // YYYY-MM-DD (IST)
  periodStart: string; // YYYY-MM-DD
  chargeStatus: string;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
// Format a YYYY-MM-DD date-only string without constructing a Date — `new
// Date("2026-11-01")` is parsed as UTC midnight and shifts the month under a
// non-IST timezone, so parse the parts directly.
const monthLabel = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${month} ${m[1]}` : iso;
};
// Day-level label for the uploaded date, e.g. "28 Nov 2026" (same TZ-safe parse).
const dayLabel = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month.slice(0, 3)} ${m[1]}` : iso;
};

/** The tenant's monthly GST tax invoices (owner-uploaded). Visible to all web
 *  roles; view/download only. Opening this list marks the Billing section seen,
 *  clearing the "new invoice" badge. */
function SubscriptionInvoicesListInner({ actionConfig }: { actionConfig: ActionConfig }) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Opening Billing = the section is seen → clear the badge.
  useEffect(() => {
    void apiRequest(actionConfig, "POST", "/me/section-seen", { section: "billing" })
      .then(() => refreshBadges())
      .catch(() => undefined);
  }, [actionConfig]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["subscription-invoices"],
    queryFn: () =>
      apiGet<{ items: SubscriptionInvoice[] }>(actionConfig, "/billing/subscription-invoices").then((r) => r.items),
  });

  async function view(inv: SubscriptionInvoice) {
    setDownloadingId(inv.id);
    setErr(null);
    // Open the tab SYNCHRONOUSLY, inside the click gesture — the PDF needs an
    // auth header so we can't point an <a href> at the API, and calling
    // window.open AFTER the await loses the user-gesture context (the browser
    // then blocks the popup or downloads instead of opening a tab). So grab the
    // tab now, fetch the authed blob, then navigate the already-open tab to it.
    const tab = window.open("about:blank", "_blank");
    // If the browser blocked the popup, `tab` is null — a second window.open
    // after the await is just as gesture-less and would be blocked too, so don't
    // pretend to retry: tell the user to allow pop-ups.
    if (!tab) {
      setErr("Please allow pop-ups for this site to open the invoice PDF.");
      setDownloadingId(null);
      return;
    }
    try {
      const blob = await apiDownload(actionConfig, `/billing/subscription-invoices/${inv.id}/file`);
      const url = URL.createObjectURL(blob);
      tab.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab.close();
      setErr(errorMessage(e, "Could not open the invoice."));
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="mt-6">
      <div className="mb-3 flex items-center gap-2">
        <span className="h-3.5 w-1 rounded-full bg-primary" />
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Tax invoices</span>
      </div>
      {err && <div className="mb-2 text-[12.5px] text-destructive">{err}</div>}
      {isLoading ? (
        <div className="text-[13px] text-muted-foreground">Loading invoices…</div>
      ) : isError ? (
        <div className="text-[13px] text-destructive">Could not load invoices.</div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full table-fixed text-[13px]">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="w-1/4 px-3 py-2.5 font-semibold">Month</th>
                <th className="w-1/4 px-3 py-2.5 font-semibold">Amount</th>
                <th className="w-1/4 px-3 py-2.5 font-semibold">Uploaded</th>
                <th className="w-1/4 px-3 py-2.5 font-semibold">Invoice</th>
              </tr>
            </thead>
            <tbody>
              {!data || data.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                    No tax invoices yet.
                  </td>
                </tr>
              ) : (
                data.map((inv) => (
                  <tr key={inv.id} className="border-t border-border text-center first:border-t-0">
                    <td className="px-3 py-2.5 font-medium text-foreground">{monthLabel(inv.periodStart)}</td>
                    <td className="px-3 py-2.5 tabular-nums">{rupeesExact(Math.round(inv.totalPaisa / 100))}</td>
                    <td className="px-3 py-2.5 tabular-nums text-muted-foreground">{dayLabel(inv.uploadedAt)}</td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => void view(inv)}
                        disabled={downloadingId === inv.id}
                        className="font-medium text-primary underline-offset-2 hover:underline disabled:opacity-50"
                      >
                        {downloadingId === inv.id ? "Opening…" : "View PDF"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export const SubscriptionInvoicesList = withQueryClient(SubscriptionInvoicesListInner);
