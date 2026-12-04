import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { requestInfo } from "@/lib/request-info";

// Append-only security & activity log for the admin area.
// Logging never throws: a failed log write must not break the action being logged.

export const LOGIN_LOCKOUT = { maxFailures: 5, windowMinutes: 15 };

export async function logAdminEvent({ actor = "", action, target = "", details = {}, headers }) {
  if (!isSupabaseConfigured() || !action) return;
  const { ip, userAgent } = requestInfo(headers);
  try {
    await getSupabase()
      .from("admin_audit_log")
      .insert({
        actor: String(actor).toLowerCase().slice(0, 254),
        action: String(action).slice(0, 64),
        target: String(target).slice(0, 300),
        details,
        ip,
        user_agent: userAgent
      });
  } catch {
    // ignore
  }
}

export async function listAdminEvents({ limit = 200, action } = {}) {
  if (!isSupabaseConfigured()) return [];
  let query = getSupabase()
    .from("admin_audit_log")
    .select("id, actor, action, target, details, ip, user_agent, created_at")
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(Number(limit) || 200, 1), 1000));
  if (action) query = query.like("action", `${action}%`);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data.map((row) => ({
    id: row.id,
    actor: row.actor,
    action: row.action,
    target: row.target,
    details: row.details,
    ip: row.ip,
    userAgent: row.user_agent,
    createdAt: row.created_at
  }));
}

/** True when this email or IP has too many recent failed sign-ins. */
export async function isLoginLocked({ email, ip }) {
  if (!isSupabaseConfigured()) return false;
  const since = new Date(Date.now() - LOGIN_LOCKOUT.windowMinutes * 60000).toISOString();
  const quote = (value) => `"${String(value).replace(/["\\]/g, "")}"`;
  const filters = [email ? `target.eq.${quote(email)}` : null, ip ? `ip.eq.${quote(ip)}` : null].filter(Boolean);
  if (!filters.length) return false;
  try {
    const { count } = await getSupabase()
      .from("admin_audit_log")
      .select("id", { count: "exact", head: true })
      .eq("action", "auth.login_failed")
      .gte("created_at", since)
      .or(filters.join(","));
    return (count || 0) >= LOGIN_LOCKOUT.maxFailures;
  } catch {
    return false;
  }
}
