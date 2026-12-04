"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { withQueryClient } from "@/components/data-table/query-provider";
import { useUrlParam } from "@/lib/use-url-state";
import { StatusPill } from "./cockpit-bits";
import { planLabel, type Ent } from "./cockpit-types";

export type CockpitView = "enterprises" | "pending" | "archived";

interface ViewConfig {
  title: string;
  subtitle: string;
  tabs: Array<{ key: string; label: string; status: string }>;
}

const VIEWS: Record<CockpitView, ViewConfig> = {
  enterprises: {
    title: "Enterprises",
    subtitle: "Active and suspended tenants. Click a company to manage its plan, users and data.",
    tabs: [
      { key: "active", label: "Active", status: "active" },
      { key: "suspended", label: "Suspended", status: "suspended" },
    ],
  },
  pending: {
    title: "Pending approvals",
    subtitle: "Companies that have submitted their onboarding and are awaiting review.",
    tabs: [{ key: "pending", label: "Pending", status: "pending" }],
  },
  archived: {
    title: "Archived",
    subtitle: "Offboarded companies. Archived tenants can be restored; purged ones are permanently wiped tombstones.",
    tabs: [
      { key: "all", label: "All", status: "archived,purged" },
      { key: "archived", label: "Archived", status: "archived" },
      { key: "purged", label: "Purged", status: "purged" },
    ],
  },
};

const istDate = (iso?: string | null): string =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

function CockpitListInner({ initial, view }: { initial: Ent[]; view: CockpitView }) {
  const cfg = VIEWS[view];
  const router = useRouter();
  const [tab, setTab] = useUrlParam("tab", { defaultValue: cfg.tabs[0].key });
  const activeTab = cfg.tabs.find((t) => t.key === tab) ?? cfg.tabs[0];
  const isDefaultTab = activeTab.key === cfg.tabs[0].key;

  // TanStack Query per the required table stack (no fetch-in-effect). The server
  // already rendered the default tab's rows, so seed them as `initialData` — the
  // first paint needs no round-trip; only a tab switch fetches.
  const { data: list = [], isLoading } = useQuery({
    queryKey: ["cockpit-enterprises", view, activeTab.status],
    queryFn: async () => {
      const res = await fetch(`/api/platform?status=${encodeURIComponent(activeTab.status)}`, { cache: "no-store" });
      const b = (await res.json()) as { data?: { enterprises?: Ent[] } };
      return b.data?.enterprises ?? [];
    },
    initialData: isDefaultTab ? initial : undefined,
  });

  const showDates = view === "archived";

  return (
    <div className="mx-auto w-full max-w-[1080px]">
      <h1 className="text-[20px] font-extrabold tracking-tight">{cfg.title}</h1>
      <p className="mb-5 mt-1 text-[13px] text-muted-foreground">{cfg.subtitle}</p>

      {cfg.tabs.length > 1 ? (
        <div className="mb-4 inline-flex gap-1 rounded-full border border-border bg-secondary p-1">
          {cfg.tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold ${
                tab === t.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-[10px] border border-border bg-card shadow-sm">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-border text-left text-[11.5px] uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-2.5 font-semibold">Company</th>
              <th className="px-4 py-2.5 font-semibold">GSTIN</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5 font-semibold">{showDates ? "Offboarded" : "Plan"}</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <SkeletonRows />
            ) : list.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  Nothing here.
                </td>
              </tr>
            ) : (
              list.map((e) => (
                <tr
                  key={e.id}
                  onClick={() => router.push(`/owner/enterprises/${e.id}`)}
                  className="cursor-pointer border-b border-border last:border-0 hover:bg-secondary/60"
                >
                  <td className="px-4 py-3">
                    <div className="font-semibold">{e.name}</div>
                    <div className="text-[12px] text-muted-foreground">{e.legalName}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px]">{e.gstin}</td>
                  <td className="px-4 py-3">
                    <StatusPill s={e.status} />
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {showDates ? istDate(e.purgedAt ?? e.archivedAt) : planLabel(e)}
                  </td>
                  <td className="px-4 py-3 text-right text-[12px] font-semibold text-primary">
                    {e.status === "pending" ? "Review →" : "Manage →"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export const CockpitList = withQueryClient(CockpitListInner);

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <tr key={i} className="border-b border-border last:border-0">
          <td className="px-4 py-3">
            <div className="h-3.5 w-40 animate-pulse rounded bg-muted" />
            <div className="mt-1.5 h-3 w-28 animate-pulse rounded bg-muted/70" />
          </td>
          <td className="px-4 py-3">
            <div className="h-3 w-32 animate-pulse rounded bg-muted" />
          </td>
          <td className="px-4 py-3">
            <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
          </td>
          <td className="px-4 py-3">
            <div className="h-3 w-20 animate-pulse rounded bg-muted" />
          </td>
          <td className="px-4 py-3" />
        </tr>
      ))}
    </>
  );
}
