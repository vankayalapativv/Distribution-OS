import { redirect } from "next/navigation";
import { getAuthToken } from "../../../../features/auth/server-session";
import { serverApiFetch } from "../../../../lib/server-api";
import { OwnerShell } from "../../../../features/cockpit/owner-shell";
import { CockpitList } from "../../../../features/cockpit/cockpit-list";

export const dynamic = "force-dynamic";

/** Pending approvals — submitted companies awaiting review. */
export default async function OwnerPendingPage() {
  const token = await getAuthToken();
  if (!token) redirect("/owner/login");

  const res = await serverApiFetch("/platform/enterprises?status=pending", {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 || res.status === 403) redirect("/owner/login");

  let initial: unknown[] = [];
  if (res.ok) initial = ((await res.json()) as { data?: { enterprises?: unknown[] } }).data?.enterprises ?? [];

  return (
    <OwnerShell active="pending">
      <CockpitList initial={initial as never} view="pending" />
    </OwnerShell>
  );
}
