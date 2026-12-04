"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { withQueryClient } from "@/components/data-table/query-provider";

interface Charge {
  id: string;
  periodStart: string;
  periodEnd: string;
  seats: number;
  amountPaisa: number;
  status: string;
  paidAt: string | null;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  hasInvoice: boolean;
}

const inr = (p: number) => (p === 0 ? "₹0" : `₹${(p / 100).toLocaleString("en-IN")}`);
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
// Parse the YYYY-MM-DD parts directly — `new Date("2026-12-01")` is UTC midnight,
// which shifts to the previous month in any timezone behind UTC.
const monthLabel = (iso: string) => {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${MONTHS[Number(m[2]) - 1] ?? ""} ${m[1]}`.trim();
};

function ChargeStatus({ s }: { s: string }) {
  const tone =
    s === "paid" ? "bg-[oklch(0.62_0.15_150/0.14)] text-[oklch(0.5_0.15_150)]" :
    s === "free" ? "bg-[oklch(0.57_0.13_60/0.16)] text-[oklch(0.5_0.13_60)]" :
    s === "void" ? "bg-muted text-muted-foreground" :
    "bg-destructive/10 text-destructive";
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${tone}`}>{s}</span>;
}

/** Owner-side upload / replace / view of the monthly GST tax-invoice PDF for one
 *  charge. Uploading a PDF replaces any existing one (deterministic R2 key). */
function InvoiceCell({
  enterpriseId,
  charge,
  onUploaded,
}: {
  enterpriseId: string;
  charge: Charge;
  onUploaded: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const url = `/api/platform/${enterpriseId}/charges/${charge.id}/invoice`;

  async function upload(file: File) {
    setBusy(true);
    setErr(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch(url, { method: "POST", body: form });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setErr(b.error?.message ?? "Upload failed.");
        return;
      }
      onUploaded();
    } catch {
      setErr("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = "";
        }}
      />
      {charge.hasInvoice && (
        <a href={url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
          View
        </a>
      )}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className="font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
      >
        {busy ? "Uploading…" : charge.hasInvoice ? "Replace" : "Upload"}
      </button>
      {err && <span className="text-[11px] text-destructive">{err}</span>}
    </div>
  );
}

/** Subscription charge history for one enterprise, with per-row GST invoice
 *  upload (loads on mount). */
function CockpitChargesInner({ enterpriseId }: { enterpriseId: string }) {
  const { data: rows, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["cockpit-charges", enterpriseId],
    queryFn: async () => {
      const res = await fetch(`/api/platform/${enterpriseId}?charges=1`, { cache: "no-store" });
      const b = (await res.json().catch(() => ({}))) as { data?: { charges?: Charge[] }; error?: { message?: string } };
      if (!res.ok) throw new Error(b.error?.message ?? "Could not load charges.");
      return b.data?.charges ?? [];
    },
  });

  if (isLoading) return <div className="text-[12.5px] text-muted-foreground">Loading charges…</div>;
  if (isError) {
    return <div className="text-[12.5px] text-destructive">{error instanceof Error ? error.message : "Could not load charges."}</div>;
  }
  if (!rows || rows.length === 0) return <div className="text-[12.5px] text-muted-foreground">No charges yet.</div>;

  return (
    <div className="overflow-hidden rounded-[7px] border border-border">
      <table className="w-full border-collapse text-[12.5px]">
        <thead>
          <tr className="border-b border-border bg-secondary text-left text-[10.5px] uppercase tracking-wide text-muted-foreground">
            <th className="px-3 py-2 font-semibold">Month</th>
            <th className="px-3 py-2 font-semibold">Seats</th>
            <th className="px-3 py-2 font-semibold">Amount</th>
            <th className="px-3 py-2 font-semibold">Status</th>
            <th className="px-3 py-2 font-semibold">Paid</th>
            <th className="px-3 py-2 font-semibold">Tax invoice</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className="border-b border-border last:border-0">
              <td className="px-3 py-2 font-medium">{monthLabel(c.periodStart)}</td>
              <td className="px-3 py-2 text-muted-foreground">{c.seats}</td>
              <td className="px-3 py-2 font-mono">{inr(c.amountPaisa)}</td>
              <td className="px-3 py-2"><ChargeStatus s={c.status} /></td>
              <td className="px-3 py-2 text-muted-foreground">
                {c.paidAt ? new Date(c.paidAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—"}
              </td>
              <td className="px-3 py-2">
                <InvoiceCell enterpriseId={enterpriseId} charge={c} onUploaded={() => void refetch()} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const CockpitCharges = withQueryClient(CockpitChargesInner);
