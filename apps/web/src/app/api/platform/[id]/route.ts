import { NextResponse } from "next/server";
import { serverApiFetch } from "../../../../lib/server-api";
import { getAuthToken } from "../../../../features/auth/server-session";
import { neonServiceAdminSession, neonAdminRemoveUser } from "../../../../lib/neon-auth-server";

/**
 * Full submitted config for one enterprise (detail-page drill-down), or — via a
 * query flag — its subscription charge history (`?charges=1`), its user accounts
 * (`?users=1`), or a streamed data export (`?export=1`, a `.zip`).
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const token = await getAuthToken();
  if (!token) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { id } = await ctx.params;
  const q = new URL(request.url).searchParams;

  if (q.get("export")) {
    // Stream the binary zip straight through, preserving the download filename.
    const res = await serverApiFetch(`/platform/enterprises/${id}/export`, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
    return new NextResponse(res.body, {
      status: 200,
      headers: {
        "Content-Type": res.headers.get("Content-Type") ?? "application/zip",
        "Content-Disposition": res.headers.get("Content-Disposition") ?? `attachment; filename="export.zip"`,
      },
    });
  }

  const path = q.get("charges")
    ? `/platform/enterprises/${id}/charges`
    : q.get("users")
      ? `/platform/enterprises/${id}/users`
      : `/platform/enterprises/${id}`;
  const res = await serverApiFetch(path, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
}

// Each cockpit action maps to a platform-admin sub-route. Unknown actions fall
// back to approve (the original behaviour).
const ACTION_PATH: Record<string, string> = {
  approve: "approve",
  pricing: "pricing",
  reject: "reject",
  enforcement: "enforcement",
  "free-period": "free-period",
  status: "status",
  profile: "profile",
  settings: "settings",
  "invoice-series": "invoice-series",
  godowns: "godowns",
  "dues-bands": "dues-bands",
  archive: "archive",
  restore: "restore",
  purge: "purge",
};

/** Owner actions on one enterprise. Body: { action, ... }. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const token = await getAuthToken();
  if (!token) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { action?: string } & Record<string, unknown>;
  const action = body.action ?? "";
  const path = ACTION_PATH[action] ?? "approve";
  const { action: _omit, ...rest } = body;
  void _omit;

  const res = await serverApiFetch(`/platform/enterprises/${id}/${path}`, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(rest),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: { purgedLoginIds?: string[] } };

  // After a successful purge, finish the job the API worker can't: remove the
  // tenant's Neon Auth login accounts (admin creds live only in this BFF). The
  // DB rows are already gone, so these are orphaned logins — best-effort.
  if (res.ok && action === "purge") {
    const loginIds = json.data?.purgedLoginIds ?? [];
    if (loginIds.length) {
      const session = await neonServiceAdminSession();
      if (session) for (const uid of loginIds) await neonAdminRemoveUser(session, uid);
    }
  }

  return NextResponse.json(json, { status: res.status });
}
