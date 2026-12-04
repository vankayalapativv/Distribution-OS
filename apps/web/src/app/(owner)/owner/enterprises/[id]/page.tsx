import { notFound, redirect } from "next/navigation";
import { getAuthToken } from "../../../../../features/auth/server-session";
import { serverApiFetch } from "../../../../../lib/server-api";
import { OwnerShell, type OwnerNavKey } from "../../../../../features/cockpit/owner-shell";
import { CockpitDetail } from "../../../../../features/cockpit/cockpit-detail";
import type { Detail } from "../../../../../features/cockpit/cockpit-types";

export const dynamic = "force-dynamic";

/** Which nav section a company belongs to, so its detail highlights the right item. */
function navFor(status: string): OwnerNavKey {
  if (status === "pending") return "pending";
  if (status === "archived" || status === "purged") return "archived";
  return "enterprises";
}

export default async function OwnerEnterpriseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const token = await getAuthToken();
  if (!token) redirect("/owner/login");
  const { id } = await params;

  const res = await serverApiFetch(`/platform/enterprises/${id}`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 || res.status === 403) redirect("/owner/login");
  if (res.status === 404) notFound();

  const detail = ((await res.json().catch(() => ({}))) as { data?: Detail }).data;
  if (!detail) notFound();

  return (
    <OwnerShell active={navFor(detail.status)}>
      <CockpitDetail initial={detail} />
    </OwnerShell>
  );
}
