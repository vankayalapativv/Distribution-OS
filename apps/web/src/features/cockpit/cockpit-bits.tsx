import type { ReactNode } from "react";
import { statusTone } from "./cockpit-types";

export function StatusPill({ s }: { s: string }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold capitalize ${statusTone(s)}`}>
      {s}
    </span>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-primary">{title}</div>
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </div>
  );
}

export function Info({ label, value, mono }: { label: string; value?: string; mono?: boolean }) {
  return (
    <div className="rounded-[7px] border border-border bg-secondary px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`mt-0.5 text-[13px] ${mono ? "font-mono" : "font-medium"}`}>{value || "—"}</div>
    </div>
  );
}
