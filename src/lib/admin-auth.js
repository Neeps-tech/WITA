import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth-options";
import { getAdmin } from "@/lib/admin-users";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function isTrueFlag(value) {
  return value === "1" || value === "true";
}

function isLocalNextAuthUrl(value) {
  if (!value) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return LOCAL_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export function isLocalDevAdminBypassEnabled() {
  const devMode = process.env.NODE_ENV !== "production";
  const bypassFlag = isTrueFlag(String(process.env.WITA_DEV_BYPASS_ADMIN || "").toLowerCase());
  const localBaseUrl = isLocalNextAuthUrl(process.env.NEXTAUTH_URL);
  return devMode && bypassFlag && localBaseUrl;
}

/**
 * The signed-in admin's session, or null.
 * Checked live on every request: the admin must still be on the roster and the
 * session's version must match (bumped on password change / "sign out everywhere").
 */
export async function getAdminSession() {
  if (isLocalDevAdminBypassEnabled()) {
    return {
      user: {
        name: "Local Dev Admin",
        email: "local-dev-admin@localhost",
        role: "owner",
        isAdmin: true
      },
      expires: "9999-12-31T23:59:59.999Z",
      localBypass: true
    };
  }

  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return null;
  }

  const admin = await getAdmin(session.user.email);
  if (!admin) {
    return null;
  }
  if ((session.sv || 1) !== (admin.sessionVersion || 1)) {
    return null;
  }

  session.user.role = admin.role;
  session.user.name = admin.name || session.user.name;
  session.user.isAdmin = true;
  return session;
}

export async function requireAdminPageSession() {
  const session = await getAdminSession();
  if (!session) {
    const { redirect } = await import("next/navigation");
    redirect("/admin/login");
  }
  return session;
}

/** For route handlers: returns { session } or { response } (401/403) to return as-is. */
export async function requireAdminApi({ ownerOnly = false } = {}) {
  const session = await getAdminSession();
  if (!session) {
    return { response: NextResponse.json({ error: "Unauthorized." }, { status: 401 }) };
  }
  if (ownerOnly && session.user.role !== "owner") {
    return { response: NextResponse.json({ error: "Only owners can do this." }, { status: 403 }) };
  }
  return { session };
}

/** Backwards-compatible helper: returns a 401 response, or null when allowed. */
export async function requireAdminApiSession() {
  const { response } = await requireAdminApi();
  return response || null;
}
