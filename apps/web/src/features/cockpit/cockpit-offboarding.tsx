"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Detail } from "./cockpit-types";

type Post = (payload: Record<string, unknown>, opts?: { refetch?: boolean }) => Promise<boolean>;

export function CockpitOffboarding({ detail, busy, post }: { detail: Detail; busy: boolean; post: Post }) {
  const [confirmName, setConfirmName] = useState("");
  const isPurged = detail.status === "purged";
  const isArchived = detail.status === "archived";
  const canArchive = detail.status === "active" || detail.status === "suspended";
  const nameMatches = confirmName.trim() === detail.name.trim();

  const archive = () => post({ action: "archive" }, { refetch: true });
  const restore = () => post({ action: "restore" }, { refetch: true });
  const purge = async () => {
    if (!nameMatches) return;
    const ok = await post({ action: "purge", confirmName }, { refetch: true });
    if (ok) setConfirmName("");
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Export — available in every state (a purged tenant still exports its retained billing history). */}
      <div className="rounded-[8px] border border-border p-3.5">
        <div className="text-[13px] font-bold">Export all data</div>
        <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
          Download a <b>.zip</b> with one spreadsheet (a sheet per table — customers, orders, invoices, collections, stock,
          users, billing, …) plus every uploaded file. Hand this to the company when they leave.
        </p>
        <a
          href={`/api/platform/${detail.id}?export=1`}
          className="mt-3 inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-[12.5px] font-semibold text-foreground hover:bg-accent"
        >
          <Download size={14} /> Download export (.zip)
        </a>
      </div>

      {isPurged ? (
        <div className="rounded-[8px] border border-border bg-muted/40 p-3.5">
          <div className="text-[13px] font-bold">Permanently purged</div>
          <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
            This company&apos;s operational data, user logins and uploaded files have been destroyed. Only its name and
            billing/charge history are retained as a tombstone.
          </p>
        </div>
      ) : canArchive ? (
        <div className="rounded-[8px] border border-border p-3.5">
          <div className="text-[13px] font-bold">Archive (offboard)</div>
          <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
            Blocks all logins and moves the company into the Archived view. <b>Reversible</b> — data is kept until you
            later purge it. Do this first when a company stops using the app.
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={archive} disabled={busy}>
            {busy ? "Archiving…" : "Archive company"}
          </Button>
        </div>
      ) : null}

      {isArchived ? (
        <>
          <div className="rounded-[8px] border border-border p-3.5">
            <div className="text-[13px] font-bold">Restore</div>
            <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
              Bring the company back to active and let its users sign in again.
            </p>
            <Button size="sm" className="mt-3" onClick={restore} disabled={busy}>
              {busy ? "Restoring…" : "Restore company"}
            </Button>
          </div>

          <div className="rounded-[8px] border border-destructive/40 bg-destructive/5 p-3.5">
            <div className="text-[13px] font-bold text-destructive">Permanently purge</div>
            <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
              Irreversibly destroys all operational data, user logins and uploaded files. Billing/charge history is kept.
              <b> This cannot be undone.</b> Export first if you haven&apos;t.
            </p>
            <Label className="mt-3 block text-[12px]">
              Type <span className="font-mono font-semibold text-foreground">{detail.name}</span> to confirm
            </Label>
            <Input
              className="mt-1 text-[13px]"
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={detail.name}
              autoComplete="off"
            />
            <Button
              variant="outline"
              size="sm"
              className="mt-3 border-destructive/50 text-destructive hover:bg-destructive/10 disabled:opacity-40"
              onClick={purge}
              disabled={busy || !nameMatches}
            >
              {busy ? "Purging…" : "Purge permanently"}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
