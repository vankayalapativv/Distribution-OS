import { redirect } from "next/navigation";
import { DashboardShell } from "@/features/shell/dashboard-shell";
import { ReportsViewLazy } from "../../../features/reports/reports-view-lazy";
import { reportCrumb } from "../../../features/reports/reports-catalog";
import { canAccessSection, dashboardForRole, requireSessionRole } from "../../../features/auth/auth-role";
import { requireAuthToken } from "../../../features/auth/server-session";
import { getMetricsApiBaseUrl } from "../../../features/dashboard/dashboard-api";

export const dynamic = "force-dynamic";

/** `str()` picks the first value when a param arrives repeated (`?k=a&k=b`). */
function str(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function ReportsPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireSessionRole();

  if (!canAccessSection(auth, "reports")) {
    redirect(dashboardForRole(auth.role));
  }

  const authToken = await requireAuthToken();
  const sp = await searchParams;
  // Drilled-in reports append their name to the trail ("… › Reports › <name>");
  // the card list leaves it off. URL-driven, so it tracks Back/Forward.
  const crumb = reportCrumb({ view: str(sp.view), key: str(sp.key), brand: str(sp.brand) });

  return (
    <DashboardShell role={auth.role} active="reports" crumb={crumb}>
      <ReportsViewLazy
        actionConfig={{ apiBaseUrl: getMetricsApiBaseUrl(), authToken }}
        role={auth.role}
      />
    </DashboardShell>
  );
}
