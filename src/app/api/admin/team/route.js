import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdminApi } from "@/lib/admin-auth";
import { addAdmin, findAuthUser, isOwnerEmail, listAdmins, normalizeEmail, removeAdmin } from "@/lib/admin-users";
import { logAdminEvent } from "@/lib/audit-log";
import { getSupabase } from "@/lib/supabase";
import { requestOrigin } from "@/lib/request-info";

export const dynamic = "force-dynamic";

function implicitClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" }
  });
}

/** Emails a "set your password" link: an invite for new users, a reset link for existing ones. */
async function sendAccessEmail(email, origin) {
  const redirectTo = `${origin}/admin/reset-password`;
  const existing = await findAuthUser(email);
  if (existing) {
    const { error } = await implicitClient().auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw new Error(error.message);
    return "reset";
  }
  const { error } = await getSupabase().auth.admin.inviteUserByEmail(email, { redirectTo });
  if (error) throw new Error(error.message);
  return "invite";
}

export async function GET() {
  const { session, response } = await requireAdminApi();
  if (response) return response;
  try {
    const items = await listAdmins();
    return NextResponse.json({ items, me: { email: session.user.email, role: session.user.role } });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Failed to load team." }, { status: 500 });
  }
}

// Invite a new admin, or re-send the access email to an existing one ({ resend: true }).
export async function POST(request) {
  const { session, response } = await requireAdminApi({ ownerOnly: true });
  if (response) return response;

  const body = await request.json().catch(() => ({}));
  const email = normalizeEmail(body.email);
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  try {
    const admin = body.resend
      ? (await listAdmins()).find((item) => item.email === email)
      : await addAdmin({ email, name: body.name, role: body.role, invitedBy: session.user.email });
    if (!admin) return NextResponse.json({ error: "Admin not found." }, { status: 404 });

    let emailStatus = "sent";
    let emailError = "";
    try {
      emailStatus = await sendAccessEmail(email, requestOrigin(request));
    } catch (error) {
      emailStatus = "failed";
      emailError = error.message;
    }

    await logAdminEvent({
      actor: session.user.email,
      action: body.resend ? "team.invite_resent" : "team.admin_added",
      target: email,
      details: { role: admin.role, email: emailStatus, ...(emailError ? { error: emailError } : {}) },
      headers: request.headers
    });

    return NextResponse.json({ item: admin, emailStatus, emailError }, { status: body.resend ? 200 : 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Couldn't add admin." }, { status: 400 });
  }
}

export async function DELETE(request) {
  const { session, response } = await requireAdminApi({ ownerOnly: true });
  if (response) return response;

  const email = normalizeEmail(new URL(request.url).searchParams.get("email"));
  if (!email) return NextResponse.json({ error: "Email is required." }, { status: 400 });
  if (email === session.user.email) {
    return NextResponse.json({ error: "You can't remove yourself." }, { status: 400 });
  }
  if (isOwnerEmail(email)) {
    return NextResponse.json(
      { error: "This owner is set in WITA_ADMIN_EMAILS and can only be removed there." },
      { status: 400 }
    );
  }

  try {
    await removeAdmin(email);
    await logAdminEvent({ actor: session.user.email, action: "team.admin_removed", target: email, headers: request.headers });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Couldn't remove admin." }, { status: 400 });
  }
}
