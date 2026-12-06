import "server-only";

import { redirect } from "next/navigation";
import { requireSessionRole, isWebRole, dashboardForRole } from "@/features/auth/auth-role";
import { getApiAuthHeaders, requireAuthToken } from "@/features/auth/server-session";
import { serverApiFetch } from "@/lib/server-api";
import type { ActionConfig } from "@/lib/api-client";
import type { BillingAccessV2, BillingChargeV2 } from "@/features/billing/billing-v2-api";
import type { SettingsRole, SystemSettings, UserProfile } from "./settings-shared";

// Public URL passed to the client component for browser-side calls (the
// browser reaches the API directly — no Worker-to-Worker restriction).
function getApiBaseUrl(): string {
  return process.env.DISTRIBUTION_OS_API_BASE_URL ?? "http://localhost:8787/api/v1";
}

export interface SettingsProps {
  role: SettingsRole;
  profile: UserProfile;
  systemSettings: SystemSettings | null;
  actionConfig: ActionConfig;
  billingAccess: BillingAccessV2 | null;
  billingCharges: BillingChargeV2[];
  checkoutReturn: "success" | "failed" | null;
  initialTab?: string;
  closeHref: string;
}

/**
 * Server-side loader for the dedicated Settings page — fetches the profile and
 * (for SUPER_ADMIN) system settings + billing, and reads the ?checkout/?tab
 * search params. `closeHref`/`initialTab` are retained for compatibility; the
 * page reads the active tab from the URL client-side.
 */
export async function loadSettingsProps(sp: { checkout?: string; tab?: string }): Promise<SettingsProps> {
  const auth = await requireSessionRole();
  if (!isWebRole(auth.role)) {
    redirect(dashboardForRole(auth.role));
  }

  const apiBaseUrl = getApiBaseUrl();
  const [headers, authToken] = await Promise.all([getApiAuthHeaders(), requireAuthToken()]);
  const isSuperAdmin = auth.role === "SUPER_ADMIN";

  // All the settings reads are independent, so fire them in ONE parallel batch
  // instead of a serial chain — profile for everyone, plus system-settings and
  // billing (access + charges) only for SUPER_ADMIN. This collapses up to four
  // sequential Worker↔API round-trips (~230–290ms each) into a single wait.
  const get = (path: string) => serverApiFetch(path, { cache: "no-store", headers });
  const [profileRes, settingsRes, billingRes, chargesRes] = await Promise.all([
    get("/me/profile"),
    isSuperAdmin ? get("/system-settings") : Promise.resolve(null),
    isSuperAdmin ? get("/billing/access") : Promise.resolve(null),
    isSuperAdmin ? get("/billing/charges") : Promise.resolve(null),
  ]);

  const profileJson = profileRes.ok ? ((await profileRes.json()) as { data: UserProfile }) : null;
  const profile: UserProfile = profileJson?.data ?? { id: "", name: "", email: null, phone: null };

  let systemSettings: SystemSettings | null = null;
  let billingAccess: BillingAccessV2 | null = null;
  let billingCharges: BillingChargeV2[] = [];
  if (settingsRes?.ok) {
    systemSettings = ((await settingsRes.json()) as { data: SystemSettings }).data;
  }
  if (billingRes?.ok) {
    billingAccess = ((await billingRes.json()) as { data: BillingAccessV2 }).data;
  }
  if (chargesRes?.ok) {
    billingCharges = ((await chargesRes.json()) as { data: { items: BillingChargeV2[] } }).data.items;
  }

  let checkoutReturn: "success" | "failed" | null = null;
  if (sp?.checkout === "success") checkoutReturn = "success";
  else if (sp?.checkout === "failed") checkoutReturn = "failed";

  return {
    role: auth.role as SettingsRole,
    profile,
    systemSettings,
    actionConfig: { apiBaseUrl, authToken },
    billingAccess,
    billingCharges,
    checkoutReturn,
    initialTab: sp?.tab,
    closeHref: dashboardForRole(auth.role),
  };
}
