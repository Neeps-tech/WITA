import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

// Who may use the admin area.
//   - Emails in WITA_ADMIN_EMAILS are always owners (they can't be removed from the UI).
//   - Other admins live in the admin_users table and are managed on the Team page.
// session_version lets us sign an admin out of every device by bumping it.

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function getOwnerEmails() {
  return (process.env.WITA_ADMIN_EMAILS || "")
    .split(",")
    .map(normalizeEmail)
    .filter(Boolean);
}

export function isOwnerEmail(email) {
  return getOwnerEmails().includes(normalizeEmail(email));
}

function fromRow(row) {
  return {
    email: row.email,
    name: row.name || "",
    role: row.role,
    sessionVersion: row.session_version,
    invitedBy: row.invited_by || "",
    createdAt: row.created_at
  };
}

/**
 * The admin record for an email, or null when the email has no admin access.
 * Owners from the env list get a row created on first use so they have a session version.
 */
export async function getAdmin(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const owner = isOwnerEmail(normalized);

  if (!isSupabaseConfigured()) {
    return owner ? { email: normalized, name: "", role: "owner", sessionVersion: 1, invitedBy: "", createdAt: null } : null;
  }

  const supabase = getSupabase();
  const { data, error } = await supabase.from("admin_users").select("*").eq("email", normalized).maybeSingle();
  if (error) throw new Error(error.message);

  if (data) {
    // Env owners are always owners, whatever the row says.
    return { ...fromRow(data), role: owner ? "owner" : data.role };
  }
  if (!owner) return null;

  const { data: created, error: insertError } = await supabase
    .from("admin_users")
    .upsert({ email: normalized, role: "owner" }, { onConflict: "email" })
    .select()
    .single();
  if (insertError) throw new Error(insertError.message);
  return fromRow(created);
}

export async function listAdmins() {
  const owners = getOwnerEmails();
  if (!isSupabaseConfigured()) {
    return owners.map((email) => ({ email, name: "", role: "owner", source: "env", createdAt: null }));
  }
  const { data, error } = await getSupabase().from("admin_users").select("*").order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  const rows = new Map(data.map((row) => [row.email, fromRow(row)]));
  for (const email of owners) {
    if (!rows.has(email)) rows.set(email, { email, name: "", role: "owner", createdAt: null });
  }
  return [...rows.values()].map((admin) => ({
    ...admin,
    role: owners.includes(admin.email) ? "owner" : admin.role,
    source: owners.includes(admin.email) ? "env" : "team"
  }));
}

export async function addAdmin({ email, name = "", role = "admin", invitedBy = "" }) {
  const normalized = normalizeEmail(email);
  const { data, error } = await getSupabase()
    .from("admin_users")
    .upsert(
      { email: normalized, name: String(name).trim().slice(0, 120), role: role === "owner" ? "owner" : "admin", invited_by: invitedBy },
      { onConflict: "email" }
    )
    .select()
    .single();
  if (error) throw new Error(error.message);
  return fromRow(data);
}

export async function removeAdmin(email) {
  const normalized = normalizeEmail(email);
  if (isOwnerEmail(normalized)) {
    throw new Error("This owner is set in WITA_ADMIN_EMAILS and can only be removed there.");
  }
  const { data, error } = await getSupabase().from("admin_users").delete().eq("email", normalized).select("email");
  if (error) throw new Error(error.message);
  if (!data.length) throw new Error("Admin not found.");
}

/** Signs the admin out of every device by invalidating existing session tokens. */
export async function bumpSessionVersion(email) {
  const admin = await getAdmin(email);
  if (!admin || !isSupabaseConfigured()) return admin?.sessionVersion || 1;
  const next = (admin.sessionVersion || 1) + 1;
  const { error } = await getSupabase()
    .from("admin_users")
    .update({ session_version: next })
    .eq("email", admin.email);
  if (error) throw new Error(error.message);
  return next;
}

/** Finds the Supabase Auth user for an email (admin API pages are 50 users by default). */
export async function findAuthUser(email) {
  const normalized = normalizeEmail(email);
  const supabase = getSupabase();
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const match = data.users.find((user) => normalizeEmail(user.email) === normalized);
    if (match) return match;
    if (data.users.length < 200) break;
  }
  return null;
}
