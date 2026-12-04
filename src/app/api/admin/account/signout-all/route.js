import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { bumpSessionVersion } from "@/lib/admin-users";
import { logAdminEvent } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

// Invalidates every session for the signed-in admin, on every device.
export async function POST(request) {
  const { session, response } = await requireAdminApi();
  if (response) return response;
  if (session.localBypass) {
    return NextResponse.json({ error: "Not available with the local dev bypass." }, { status: 400 });
  }

  await bumpSessionVersion(session.user.email);
  await logAdminEvent({
    actor: session.user.email,
    action: "auth.signed_out_everywhere",
    target: session.user.email,
    headers: request.headers
  });
  return NextResponse.json({ ok: true });
}
