import { NextResponse } from "next/server";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { bumpSessionVersion, getAdmin, normalizeEmail } from "@/lib/admin-users";
import { logAdminEvent } from "@/lib/audit-log";
import { passwordProblem } from "@/lib/password-policy";

export const dynamic = "force-dynamic";

// Completes a password reset or an invite: the browser sends the one-time access token
// from the Supabase email link, we verify it server-side and set the new password.
export async function POST(request) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Password reset isn't available on this server." }, { status: 503 });
    }
    const { accessToken, password, kind } = await request.json().catch(() => ({}));
    if (typeof accessToken !== "string" || accessToken.length < 20 || accessToken.length > 4096) {
      return NextResponse.json({ error: "This link is invalid or has expired. Request a new one." }, { status: 400 });
    }

    const supabase = getSupabase();
    const { data: userData, error: userError } = await supabase.auth.getUser(accessToken);
    const user = userData?.user;
    if (userError || !user?.email) {
      return NextResponse.json({ error: "This link is invalid or has expired. Request a new one." }, { status: 400 });
    }

    const email = normalizeEmail(user.email);
    const admin = await getAdmin(email);
    if (!admin) {
      await logAdminEvent({ actor: email, action: "auth.reset_denied", target: email, details: { reason: "not_an_admin" }, headers: request.headers });
      return NextResponse.json({ error: "This account doesn't have admin access." }, { status: 403 });
    }

    const problem = passwordProblem(password, email);
    if (problem) {
      return NextResponse.json({ error: problem }, { status: 400 });
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true
    });
    if (updateError) {
      return NextResponse.json({ error: updateError.message || "Couldn't update the password." }, { status: 400 });
    }

    // Sign out every existing session, and end the one-time Supabase session from the link.
    await bumpSessionVersion(email);
    await supabase.auth.admin.signOut(accessToken, "global").catch(() => {});

    await logAdminEvent({
      actor: email,
      action: kind === "invite" ? "auth.invite_accepted" : "auth.password_reset",
      target: email,
      headers: request.headers
    });

    return NextResponse.json({ ok: true, email });
  } catch {
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
