"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useUrlParam } from "@/lib/use-url-state";
import { StatusPill } from "./cockpit-bits";
import { CockpitOverview } from "./cockpit-detail-overview";
import { CockpitBilling } from "./cockpit-detail-billing";
import { CockpitUsers } from "./cockpit-detail-users";
import { CockpitOffboarding } from "./cockpit-offboarding";
import type { Detail } from "./cockpit-types";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "billing", label: "Billing & charges" },
  { key: "users", label: "Users" },
  { key: "data", label: "Data & offboarding" },
];

export function CockpitDetail({ initial }: { initial: Detail }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail>(initial);
  const [tab, setTab] = useUrlParam("tab", { defaultValue: "overview" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function refetch() {
    const res = await fetch(`/api/platform/${detail.id}`, { cache: "no-store" });
    const b = (await res.json().catch(() => ({}))) as { data?: Detail };
    if (b.data) setDetail(b.data);
  }

  // One POST per action to the BFF. Returns true on success; refetches the detail
  // for in-place changes (status / pricing / profile edits).
  async function post(payload: Record<string, unknown>, opts: { refetch?: boolean } = {}): Promise<boolean> {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/platform/${detail.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const b = (await res.json().catch(() => ({}))) as { error?: { message?: string } | string };
      if (!res.ok) {
        setErr((typeof b.error === "string" ? b.error : b.error?.message) ?? "Action failed.");
        return false;
      }
      if (opts.refetch) await refetch();
      return true;
    } catch {
      setErr("Network error.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const activeTab = TABS.find((t) => t.key === tab)?.key ?? "overview";

  return (
    <div className="mx-auto w-full max-w-[1080px]">
      <button
        onClick={() => router.back()}
        className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={14} /> Back
      </button>

      <div className="flex items-center gap-2.5">
        <h1 className="text-[20px] font-extrabold tracking-tight">{detail.name}</h1>
        <StatusPill s={detail.status} />
      </div>
      <p className="mt-1 text-[13px] text-muted-foreground">{detail.legalName}</p>

      <div className="mb-5 mt-4 flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3.5 py-2 text-[13px] font-semibold transition-colors ${
              activeTab === t.key
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {err ? (
        <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-[13px] text-destructive">
          {err}
        </div>
      ) : null}

      {activeTab === "overview" ? <CockpitOverview detail={detail} busy={busy} onSave={(p) => post(p, { refetch: true })} /> : null}
      {activeTab === "billing" ? <CockpitBilling detail={detail} busy={busy} post={post} /> : null}
      {activeTab === "users" ? <CockpitUsers enterpriseId={detail.id} /> : null}
      {activeTab === "data" ? <CockpitOffboarding detail={detail} busy={busy} post={post} /> : null}
    </div>
  );
}
