import { NextResponse } from "next/server";
import { serverApiFetch } from "../../../../../../../lib/server-api";
import { getAuthToken } from "../../../../../../../features/auth/server-session";

/**
 * Owner cockpit → one enterprise's monthly subscription tax invoice.
 *
 * POST: forward the uploaded PDF (multipart `file`) to the platform-admin upload
 * route — it stores the PDF in R2 and records/derives the invoice against the
 * charge (replace-by-charge). GET: stream the stored PDF back for preview.
 * Both run owner-scoped on the API via the forwarded bearer token.
 */
type Params = { params: Promise<{ id: string; chargeId: string }> };

export async function POST(request: Request, ctx: Params): Promise<NextResponse> {
  const token = await getAuthToken();
  if (!token) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { id, chargeId } = await ctx.params;

  const incoming = await request.formData().catch(() => null);
  const file = incoming?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: { message: "Attach the invoice PDF." } }, { status: 422 });
  }
  const form = new FormData();
  form.set("file", file, file.name || "invoice.pdf");

  const res = await serverApiFetch(`/platform/enterprises/${id}/charges/${chargeId}/subscription-invoice`, {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
}

export async function GET(_request: Request, ctx: Params): Promise<NextResponse> {
  const token = await getAuthToken();
  if (!token) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { id, chargeId } = await ctx.params;

  const res = await serverApiFetch(`/platform/enterprises/${id}/charges/${chargeId}/subscription-invoice`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
  return new NextResponse(res.body, {
    status: 200,
    headers: {
      "Content-Type": res.headers.get("Content-Type") ?? "application/pdf",
      "Content-Disposition": "inline",
    },
  });
}
