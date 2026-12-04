import { redirect } from "next/navigation";
import { getAuthToken } from "../../../features/auth/server-session";
import { serverApiFetch } from "../../../lib/server-api";
import { OwnerShell } from "../../../features/cockpit/owner-shell";
import { CockpitList } from "../../../features/cockpit/cockpit-list";

export const dynamic = "force-dynamic";

/** Enterprises (active + suspended tenants). Default landing of the cockpit. */
export default async function OwnerPage() {
  const token = await getAuthToken();
  if (!token) redirect("/owner/login");

  const res = await serverApiFetch("/platform/enterprises?status=active", {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 || res.status === 403) redirect("/owner/login");

  let initial: unknown[] = [];
  if (res.ok) initial = ((await res.json()) as { data?: { enterprises?: unknown[] } }).data?.enterprises ?? [];

  return (
    <OwnerShell active="enterprises">
      <CockpitList initial={initial as never} view="enterprises" />
    </OwnerShell>
  );
}
