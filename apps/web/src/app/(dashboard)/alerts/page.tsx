import { redirect } from "next/navigation";
import { canAccessSection, dashboardForRole, requireSessionRole } from "../../../features/auth/auth-role";
import { getActionConfig } from "../../../features/alerts/alerts-api";
import { AlertsList } from "../../../features/alerts/alerts-list";
import { requireAuthToken } from "../../../features/auth/server-session";

export const dynamic = "force-dynamic";

// The alert list is fetched CLIENT-side (TanStack Query in <AlertsList>) so the
// page server-renders instantly — the server component only does the auth gate
// and hands down the role + actionConfig.
export default async function AlertsPage() {
  const auth = await requireSessionRole();
  const authToken = await requireAuthToken();

  if (!canAccessSection(auth, "alerts")) {
    redirect(dashboardForRole(auth.role));
  }

  const config = getActionConfig();

  return (
    <AlertsList
      role={auth.role as "SUPER_ADMIN" | "MANAGER"}
      actionConfig={{ ...config, authToken }}
    />
  );
}
