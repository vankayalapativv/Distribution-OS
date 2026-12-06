import { redirect } from "next/navigation";
import { canAccessSection, canPerformAction, dashboardForRole, requireSessionRole } from "@/features/auth/auth-role";
import { requireAuthToken } from "@/features/auth/server-session";
import { getActionConfig } from "@/features/customers/customers-api";
import { CustomerCreateView } from "@/features/customers/customer-create-view";

export const dynamic = "force-dynamic";

// Dedicated "Add customer" page (replaces the old list modal). Same gate as the
// list's "+ Add Customer" action: the customers section + the customers.edit
// capability. The form + redirect live in the client view.
export default async function NewCustomerPage() {
  const auth = await requireSessionRole();
  const authToken = await requireAuthToken();

  if (!canAccessSection(auth, "customers") || !canPerformAction(auth, "customers.edit")) {
    redirect(dashboardForRole(auth.role));
  }

  const config = getActionConfig();

  return (
    <CustomerCreateView
      role={auth.role as "SUPER_ADMIN" | "MANAGER" | "ACCOUNTANT"}
      actionConfig={{ ...config, authToken }}
    />
  );
}
