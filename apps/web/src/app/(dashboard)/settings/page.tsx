export const dynamic = "force-dynamic";

import { SettingsView } from "@/features/settings/settings-view";
import { loadSettingsProps } from "@/features/settings/settings-loader";

// Settings is a dedicated page (no modal): it renders inside DashboardShell with
// its own two-pane UI. The billing payment-return redirect (?checkout=) and a
// deep-link (?tab=) both land here; the view reads them from the URL.
export default async function SettingsRoute({
  searchParams,
}: {
  readonly searchParams: Promise<{ checkout?: string; tab?: string }>;
}) {
  const props = await loadSettingsProps(await searchParams);
  return (
    <SettingsView
      role={props.role}
      profile={props.profile}
      systemSettings={props.systemSettings}
      actionConfig={props.actionConfig}
      billingAccess={props.billingAccess}
      billingCharges={props.billingCharges}
      checkoutReturn={props.checkoutReturn}
    />
  );
}
