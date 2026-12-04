import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { requireAdminApi } from "@/lib/admin-auth";
import { checkSupabasePassword } from "@/lib/auth-options";
import { bumpSessionVersion } from "@/lib/admin-users";
import { isLoginLocked, logAdminEvent } from "@/lib/audit-log";
import { passwordProblem } from "@/lib/password-policy";
import { requestInfo } from "@/lib/request-info";

export const dynamic = "force-dynamic";

// Change password while signed in. Requires the current password; signs out other sessions.
export async function POST(request) {
  const { session, response } = await requireAdminApi();
  if (response) return response;
  if (session.localBypass) {
    return NextResponse.json({ error: "Not available with the local dev bypass." }, { status: 400 });
  }

  const email = session.user.email;
  const { currentPassword, newPassword } = await request.json().catch(() => ({}));

  if (await isLoginLocked({ email, ip: requestInfo(request.headers).ip })) {
    return NextResponse.json({ error: "Too many failed attempts. Try again in 15 minutes." }, { status: 429 });
  }

  const user = typeof currentPassword === "string" ? await checkSupabasePassword(email, currentPassword) : null;
  if (!user) {
    await logAdminEvent({ actor: email, action: "auth.login_failed", target: email, details: { reason: "wrong_current_password" }, headers: request.headers });
    return NextResponse.json({ error: "Your current password is incorrect." }, { status: 400 });
  }

  const problem = passwordProblem(newPassword, email);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  if (newPassword === currentPassword) {
    return NextResponse.json({ error: "Choose a password you haven't just used." }, { status: 400 });
  }

  const { error } = await getSupabase().auth.admin.updateUserById(user.id, { password: newPassword });
  if (error) {
    return NextResponse.json({ error: error.message || "Couldn't update the password." }, { status: 400 });
  }

  await bumpSessionVersion(email);
  await logAdminEvent({ actor: email, action: "auth.password_changed", target: email, headers: request.headers });

  // The caller's own session is now invalid too; the client signs back in.
  return NextResponse.json({ ok: true });
}
