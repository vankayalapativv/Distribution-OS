"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  CalendarClock,
  CreditCard,
  Lock,
  LogOut,
  Plug,
  Search,
  SlidersHorizontal,
  User,
  type LucideIcon,
} from "lucide-react";
import type { ActionConfig } from "@/lib/api-client";
import { searchKey, searchMatch } from "@/lib/search";
import { useUrlState } from "@/lib/use-url-state";
import { DashboardShell } from "@/features/shell/dashboard-shell";
import { BillingCardV2 } from "@/features/billing/billing-card-v2";
import { SubscriptionInvoicesList } from "@/features/billing/subscription-invoices-list";
import type { BillingAccessV2, BillingChargeV2 } from "@/features/billing/billing-v2-api";
import { PanelHeader, type SettingsRole, type SystemSettings, type UserProfile } from "./settings-shared";
import { AccountPanel } from "./settings-profile";
import { SecurityPanel } from "./settings-security";
import { CompanyPanel } from "./settings-company";
import { RulesPanel } from "./settings-rules";
import { McpPanel } from "./settings-mcp";
import { DuesPanel } from "./settings-dues";

type SectionKey = "account" | "security" | "company" | "billing" | "rules" | "dues" | "mcp";

interface SettingsViewProps {
  readonly role: SettingsRole;
  readonly profile: UserProfile;
  readonly systemSettings: SystemSettings | null;
  readonly actionConfig: ActionConfig;
  readonly billingAccess?: BillingAccessV2 | null;
  readonly billingCharges?: BillingChargeV2[];
  readonly checkoutReturn?: "success" | "failed" | null;
}

/**
 * The dedicated Settings page — the same two-pane UI the old modal used (left
 * rail: search + section nav + Sign out; right: the active panel), now rendered
 * as a real page inside <DashboardShell>. The active section is URL-backed
 * (?tab=) so Back/Forward, refresh and sharing restore it; a billing payment
 * return (?checkout=) forces the Billing section. There is no close control —
 * users leave via the sidebar / breadcrumb / browser Back.
 */
export function SettingsView({
  role,
  profile,
  systemSettings,
  actionConfig,
  billingAccess = null,
  billingCharges = [],
  checkoutReturn = null,
}: SettingsViewProps) {
  const url = useUrlState();

  const sections = useMemo(
    () =>
      (
        [
          { key: "account", label: "Account", Icon: User, show: true },
          { key: "security", label: "Security", Icon: Lock, show: true },
          { key: "company", label: "Company", Icon: Building2, show: role === "SUPER_ADMIN" && !!systemSettings },
          // Billing shows for every web role: SUPER_ADMIN gets the pay card +
          // charges, all three roles get the GST tax-invoice list below it.
          { key: "billing", label: "Billing", Icon: CreditCard, show: true },
          { key: "rules", label: "Business Rules", Icon: SlidersHorizontal, show: role === "SUPER_ADMIN" && !!systemSettings },
          { key: "dues", label: "Collection Dues", Icon: CalendarClock, show: role === "SUPER_ADMIN" },
          { key: "mcp", label: "MCP", Icon: Plug, show: role === "SUPER_ADMIN" },
        ] as Array<{ key: SectionKey; label: string; Icon: LucideIcon; show: boolean }>
      ).filter((s) => s.show),
    [role, systemSettings],
  );

  const keys = sections.map((s) => s.key);
  // Active section is URL-backed (?tab=); a billing payment-return forces billing.
  // Section switches use "replace" so they don't pile up in the Back history.
  const tabParam = url.get("tab") as SectionKey;
  const preferred = (checkoutReturn ? "billing" : tabParam) || "account";
  const active: SectionKey = keys.includes(preferred) ? preferred : "account";
  // Shallow URL write: switching sections must NOT re-run the server page (it would
  // flash settings/loading.tsx on every click); the panel is chosen client-side.
  const setActive = (key: SectionKey) => url.set({ tab: key }, "shallow");
  const [query, setQuery] = useState("");

  const nq = searchKey(query);
  const filtered = nq ? sections.filter((s) => searchMatch(s.label, nq)) : sections;

  return (
    <DashboardShell role={role} contentClassName="flex min-h-0 flex-1 flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7">
      <div
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm sm:flex-row"
        aria-label="Settings"
      >
        {/* Left rail */}
        <aside className="flex shrink-0 flex-col gap-1 border-b border-border bg-muted/40 p-3 sm:w-60 sm:border-b-0 sm:border-r sm:p-4">
          <div className="mb-2 flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-muted-foreground">
            <Search size={15} className="shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search settings"
              aria-label="Search settings"
              className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
          <p className="px-2 pb-1 pt-1 text-[11px] font-semibold tracking-wider text-muted-foreground">SETTINGS</p>
          <nav className="flex gap-1 overflow-x-auto sm:flex-col sm:overflow-visible">
            {filtered.map((s) => (
              <button
                key={s.key}
                onClick={() => setActive(s.key)}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active === s.key
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <s.Icon size={16} />
                {s.label}
              </button>
            ))}
          </nav>
          <div className="mt-auto hidden pt-2 sm:block">
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
              >
                <LogOut size={16} />
                Sign out
              </button>
            </form>
          </div>
        </aside>

        {/* Right panel */}
        <section className="relative min-w-0 flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          {active === "account" && <AccountPanel role={role} profile={profile} actionConfig={actionConfig} />}
          {active === "security" && <SecurityPanel />}
          {active === "company" && systemSettings && (
            <CompanyPanel company={systemSettings.company} actionConfig={actionConfig} />
          )}
          {active === "billing" && (
            <>
              <PanelHeader
                title="Billing"
                subtitle={
                  billingAccess ? "Monthly payment, billed for all active users." : "Your monthly subscription tax invoices."
                }
              />
              {billingAccess && (
                <BillingCardV2 initialAccess={billingAccess} initialCharges={billingCharges} actionConfig={actionConfig} />
              )}
              <SubscriptionInvoicesList actionConfig={actionConfig} />
            </>
          )}
          {active === "rules" && systemSettings && <RulesPanel />}
          {active === "dues" && <DuesPanel actionConfig={actionConfig} />}
          {active === "mcp" && <McpPanel actionConfig={actionConfig} />}
        </section>
      </div>
    </DashboardShell>
  );
}
