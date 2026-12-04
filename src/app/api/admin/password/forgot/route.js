import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { getAdmin, normalizeEmail } from "@/lib/admin-users";
import { logAdminEvent } from "@/lib/audit-log";
import { requestOrigin } from "@/lib/request-info";

export const dynamic = "force-dynamic";

// Always answers the same way so it can't be used to discover which emails are admins.
const GENERIC = {
  message: "If that email belongs to an admin, a reset link is on its way. Check your inbox (and spam)."
};

async function recentResetCount(email) {
  const since = new Date(Date.now() - 60 * 60000).toISOString();
  const { count } = await getSupabase()
    .from("admin_audit_log")
    .select("id", { count: "exact", head: true })
    .eq("action", "auth.reset_requested")
    .eq("target", email)
    .gte("created_at", since);
  return count || 0;
}

export async function POST(request) {
  try {
    const { email: rawEmail } = await request.json().catch(() => ({}));
    const email = normalizeEmail(rawEmail);
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Password reset isn't available on this server." }, { status: 503 });
    }

    const admin = await getAdmin(email);
    if (!admin) {
      await logAdminEvent({ actor: email, action: "auth.reset_ignored", target: email, details: { reason: "not_an_admin" }, headers: request.headers });
      return NextResponse.json(GENERIC);
    }
    if ((await recentResetCount(email)) >= 3) {
      await logAdminEvent({ actor: email, action: "auth.reset_ignored", target: email, details: { reason: "rate_limited" }, headers: request.headers });
      return NextResponse.json(GENERIC);
    }

    // Implicit flow: the email link lands on /admin/reset-password with tokens in the URL hash,
    // which the reset page hands to our server to verify.
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" }
    });
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${requestOrigin(request)}/admin/reset-password`
    });

    await logAdminEvent({
      actor: email,
      action: "auth.reset_requested",
      target: email,
      details: error ? { error: error.message } : {},
      headers: request.headers
    });

    return NextResponse.json(GENERIC);
  } catch {
    return NextResponse.json(GENERIC);
  }
}
