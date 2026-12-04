"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { basePaisaFromInclusive, freeModeFromConfig, freePayload, type FreeMode } from "./cockpit-billing";
import { CockpitPriceFields } from "./cockpit-price-fields";
import { CockpitFreeMode } from "./cockpit-free-mode";
import { CockpitCharges } from "./cockpit-charges";
import type { Detail } from "./cockpit-types";

type Post = (payload: Record<string, unknown>, opts?: { refetch?: boolean }) => Promise<boolean>;

export function CockpitBilling({ detail, busy, post }: { detail: Detail; busy: boolean; post: Post }) {
  const initialModel = detail.billing?.model === "flat" ? "flat" : "per_seat";
  const inclusive = initialModel === "flat" ? detail.billing?.flatAmountPaisa : detail.billing?.unitAmountPaisa;
  const base = basePaisaFromInclusive(inclusive);

  const [model, setModel] = useState<"per_seat" | "flat">(initialModel);
  const [amount, setAmount] = useState(base > 0 ? String(base / 100) : initialModel === "flat" ? "999" : "600");
  const [freeMode, setFreeMode] = useState<FreeMode>(freeModeFromConfig(detail.billing));
  const [freeMonths, setFreeMonths] = useState("2");
  const [reason, setReason] = useState("");

  const amountPaisa = Math.round(Number(amount) * 100);
  const approve = () => post({ action: "approve", model, amountPaisa, ...freePayload(freeMode, Number(freeMonths)) });
  const savePrice = () => post({ action: "pricing", model, amountPaisa }, { refetch: true });
  const saveFree = () => post({ action: "free-period", ...freePayload(freeMode, Number(freeMonths)) }, { refetch: true });
  const reject = () => post({ action: "reject", reason });
  const setStatus = (op: "suspend" | "reactivate") => post({ action: "status", op }, { refetch: true });
  const setEnforcement = (next: boolean) => post({ action: "enforcement", enforced: next }, { refetch: true });
  const enforced = Boolean(detail.billing?.enforced);

  if (detail.status === "pending") {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-[8px] border border-border p-3.5">
          <div className="mb-2.5 text-[13px] font-bold">Approve &amp; set plan</div>
          <div className="flex flex-col gap-3">
            <CockpitPriceFields model={model} amount={amount} onModel={setModel} onAmount={setAmount} disabled={busy} />
            <CockpitFreeMode mode={freeMode} months={freeMonths} onMode={setFreeMode} onMonths={setFreeMonths} disabled={busy} />
            <Button className="w-full" onClick={approve} disabled={busy || !amount}>
              {busy ? "Approving…" : "Approve"}
            </Button>
          </div>
        </div>
        <div className="rounded-[8px] border border-border p-3.5">
          <div className="mb-2.5 text-[13px] font-bold">Reject</div>
          <Label className="text-[12px]">Reason (shown to the applicant)</Label>
          <Textarea
            className="mt-1 min-h-[72px] text-[13px]"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="What needs to change?"
          />
          <Button
            variant="outline"
            className="mt-3 w-full border-destructive/40 text-destructive hover:bg-destructive/10"
            onClick={reject}
            disabled={busy || !reason.trim()}
          >
            {busy ? "Rejecting…" : "Reject"}
          </Button>
        </div>
      </div>
    );
  }

  if (detail.status === "rejected" || detail.status === "archived" || detail.status === "purged") {
    return (
      <div className="rounded-[8px] border border-border bg-muted/40 p-3.5 text-[13px] text-muted-foreground">
        Billing is unavailable for a {detail.status} enterprise.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {detail.status === "suspended" ? (
        <div className="rounded-[8px] border border-border bg-muted/40 p-3.5">
          <div className="text-[13px] font-bold">Account suspended</div>
          <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
            All users are blocked; data is retained. Reactivate to restore access.
          </p>
          <Button className="mt-3" size="sm" onClick={() => setStatus("reactivate")} disabled={busy}>
            {busy ? "Working…" : "Reactivate account"}
          </Button>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-[8px] border border-border p-3.5">
          <div className="mb-2.5 text-[13px] font-bold">Plan &amp; price</div>
          <CockpitPriceFields model={model} amount={amount} onModel={setModel} onAmount={setAmount} disabled={busy} />
          <Button className="mt-3 w-full" size="sm" onClick={savePrice} disabled={busy || !amount}>
            {busy ? "Saving…" : "Save price"}
          </Button>
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            An unpaid current month re-prices immediately; a paid month never changes.
          </p>
        </div>
        <div className="rounded-[8px] border border-border p-3.5">
          <div className="mb-2.5 text-[13px] font-bold">Free period</div>
          <CockpitFreeMode mode={freeMode} months={freeMonths} onMode={setFreeMode} onMonths={setFreeMonths} disabled={busy} />
          <Button className="mt-3 w-full" size="sm" onClick={saveFree} disabled={busy}>
            {busy ? "Saving…" : "Save free period"}
          </Button>
        </div>
      </div>

      <div className="rounded-[8px] border border-border p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[13px] font-bold">Billing enforcement</div>
            <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
              {enforced ? "On — app is blocked (402) if unpaid past the 7-day grace." : "Off — never blocked for non-payment."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enforced}
            aria-label="Billing enforcement"
            disabled={busy}
            onClick={() => setEnforcement(!enforced)}
            className={`relative h-6 w-11 flex-none rounded-full transition-colors disabled:opacity-50 ${enforced ? "bg-primary" : "bg-input"}`}
          >
            <span
              className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${enforced ? "translate-x-5" : "translate-x-0"}`}
            />
          </button>
        </div>
      </div>

      <div className="rounded-[8px] border border-border p-3.5">
        <div className="mb-2 text-[13px] font-bold">Subscription charges</div>
        <CockpitCharges enterpriseId={detail.id} />
      </div>

      {detail.status === "active" ? (
        <div className="rounded-[8px] border border-destructive/30 p-3.5">
          <div className="text-[13px] font-bold text-destructive">Suspend account</div>
          <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
            Blocks all users immediately. Data is kept; reactivate anytime.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3 border-destructive/40 text-destructive hover:bg-destructive/10"
            onClick={() => setStatus("suspend")}
            disabled={busy}
          >
            {busy ? "Working…" : "Suspend"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
