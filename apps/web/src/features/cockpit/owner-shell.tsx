"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";

export type OwnerNavKey = "enterprises" | "pending" | "archived";

const NAV: Array<{ key: OwnerNavKey; label: string; href: string; hint: string }> = [
  { key: "enterprises", label: "Enterprises", href: "/owner", hint: "Active & suspended tenants" },
  { key: "pending", label: "Pending", href: "/owner/pending", hint: "Submitted companies awaiting approval" },
  { key: "archived", label: "Archived", href: "/owner/archived", hint: "Offboarded & purged tenants" },
];

/**
 * Chrome for the platform-owner cockpit. Deliberately MIRRORS the tenant
 * `DashboardShell` (sticky white `h-14` top bar with the "Distribution OS" brand,
 * `bg-slate-50` body, a `w-[240px]` left sidebar that collapses to an off-canvas
 * drawer below `lg`) so the cockpit reads as the same product — but it is its own
 * component so changes here never touch the live tenant chrome. The avatar/Settings
 * link is replaced by a real Log out button; nav is the control-plane sections.
 */
export function OwnerShell({ active, children }: { active?: OwnerNavKey; children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-foreground">
      {/* ── Full-width top bar ── */}
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b border-border bg-white px-4 sm:px-6">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            className="-ml-1 grid size-9 place-items-center rounded-md text-foreground hover:bg-accent lg:hidden"
          >
            <Menu size={20} />
          </button>
          <a
            href="/owner"
            aria-label="Distribution OS — owner cockpit"
            className="flex flex-col leading-none transition-opacity hover:opacity-80"
          >
            <span className="text-base font-extrabold tracking-tight text-primary sm:text-lg">Distribution OS</span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Owner</span>
          </a>
        </div>
        <form action="/api/auth/logout" method="POST">
          <button
            type="submit"
            className="rounded-md border border-border px-3 py-1.5 text-[12.5px] font-semibold text-foreground hover:bg-accent"
          >
            Log out
          </button>
        </form>
      </header>

      {/* ── Body ── */}
      <div className="flex flex-1">
        {drawerOpen ? (
          <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" aria-hidden onClick={() => setDrawerOpen(false)} />
        ) : null}

        {/* ── Sidebar (drawer <lg, static ≥lg) ── */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-[240px] flex-none flex-col transform border-r border-border bg-white transition-transform lg:static lg:z-auto lg:translate-x-0 ${
            drawerOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          <div className="flex h-14 items-center justify-between border-b border-border px-5 lg:hidden">
            <span className="text-[13px] font-bold">Menu</span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="grid size-8 place-items-center rounded-md hover:bg-accent"
            >
              <X size={18} />
            </button>
          </div>
          <nav className="flex flex-col gap-0.5 p-3">
            <div className="px-2 pb-1.5 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              Control plane
            </div>
            {NAV.map((n) => (
              <a
                key={n.key}
                href={n.href}
                title={n.hint}
                onClick={() => setDrawerOpen(false)}
                className={`rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
                  active === n.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {n.label}
              </a>
            ))}
          </nav>
          <div className="mt-auto hidden border-t border-border p-3 text-[11px] text-muted-foreground lg:block">
            Platform owner · vardhansystems
          </div>
        </aside>

        {/* ── Main ── */}
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="flex flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7">{children}</main>
        </div>
      </div>
    </div>
  );
}
