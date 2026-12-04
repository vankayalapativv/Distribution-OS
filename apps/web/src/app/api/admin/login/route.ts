import { NextResponse } from "next/server";
import { serverApiFetch } from "../../../../lib/server-api";
import { neonJwtFromSession, neonSignIn } from "../../../../lib/neon-auth-server";

const SESSION_COOKIE = "sa_session";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

/**
 * Platform-owner sign-in for the `/admin` cockpit. Signs in via Neon Auth, then
 * confirms the account is a platform owner (the API's /platform/* returns 403
 * otherwise). The owner has no enterprise role, so this is separate from /login.
 */
export async function POST(request: Request): Promise<NextResponse> {
  let email = "", password = "";
  try {
    const b = (await request.json()) as { email?: string; password?: string };
    email = String(b.email ?? "").trim();
    password = String(b.password ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!email || !password) return NextResponse.json({ error: "Email and password are required." }, { status: 400 });

  const userAgent = request.headers.get("user-agent");
  const signIn = await neonSignIn(email, password, userAgent);
  if (!signIn.ok || !signIn.session) {
    return NextResponse.json({ error: signIn.error ?? "Invalid email or password." }, { status: 401 });
  }

  // Sign-in succeeded; now confirm the account is a platform owner by calling a
  // platform route. Distinguish the owner gate rejecting the caller (401/403 →
  // "not an owner") from an upstream failure (token mint, 5xx, network): the
  // latter must NOT masquerade as a permission denial, or a transient API error
  // reads as "this account isn't an owner" and sends everyone chasing auth.
  const jwt = await neonJwtFromSession(signIn.session);
  if (!jwt) {
    return NextResponse.json({ error: "Could not complete sign-in. Please try again." }, { status: 502 });
  }
  const check = await serverApiFetch("/platform/enterprises", {
    cache: "no-store",
    headers: { Authorization: `Bearer ${jwt}` },
  }).catch(() => null);
  if (!check) {
    return NextResponse.json({ error: "Sign-in service is unavailable. Please try again." }, { status: 502 });
  }
  if (check.status === 401 || check.status === 403) {
    return NextResponse.json({ error: "This account is not a platform owner." }, { status: 403 });
  }
  if (!check.ok) {
    return NextResponse.json({ error: "Sign-in service is unavailable. Please try again." }, { status: 502 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, signIn.session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  return response;
}
