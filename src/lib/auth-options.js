import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase";
import { getAdmin, getOwnerEmails, isOwnerEmail, normalizeEmail } from "@/lib/admin-users";
import { isLoginLocked, logAdminEvent } from "@/lib/audit-log";
import { requestInfo } from "@/lib/request-info";

// Admin sign-in uses Supabase Auth email + password. An admin must:
//   1. exist as a confirmed user in Supabase Auth, and
//   2. be an owner (WITA_ADMIN_EMAILS) or on the admin Team list (admin_users table).
// next-auth keeps the session as a signed JWT that also carries the admin's session
// version; bumping that version (password change, "sign out everywhere") revokes it.

export const PASSWORD_PROVIDER_ID = "supabase-password";
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

function isRealValue(value) {
  return Boolean(value) && !value.startsWith("replace-with-");
}

/** Kept for callers that only need the env owner list. */
export function getAdminAllowlist() {
  return getOwnerEmails();
}

/** Sync check against the env owner list only; use getAdmin() for the full roster. */
export function isAdminEmail(email) {
  return isOwnerEmail(email);
}

export function isGoogleLoginConfigured() {
  return isRealValue(process.env.GOOGLE_CLIENT_ID) && isRealValue(process.env.GOOGLE_CLIENT_SECRET);
}

export function isPasswordLoginConfigured() {
  return isSupabaseConfigured() && isRealValue(process.env.NEXTAUTH_SECRET);
}

/** A throwaway Supabase client for password checks (never persists a session). */
export function passwordCheckClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

/** Returns the Supabase user when the password is right, otherwise null. */
export async function checkSupabasePassword(email, password) {
  const supabase = passwordCheckClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data?.user) return null;
  // Revoke this Supabase session right away; next-auth holds the admin session instead.
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  return data.user;
}

async function authorizeWithPassword(credentials, req) {
  const email = normalizeEmail(credentials?.email);
  const password = typeof credentials?.password === "string" ? credentials.password : "";
  const headers = req?.headers;
  const { ip } = requestInfo(headers);

  if (!email || !password || password.length > 256 || !isSupabaseConfigured()) {
    return null;
  }

  if (await isLoginLocked({ email, ip })) {
    await logAdminEvent({ actor: email, action: "auth.login_blocked", target: email, headers });
    throw new Error("TooManyAttempts");
  }

  const fail = async (reason) => {
    await logAdminEvent({ actor: email, action: "auth.login_failed", target: email, details: { reason }, headers });
    return null;
  };

  const admin = await getAdmin(email);
  if (!admin) return fail("not_an_admin");

  const user = await checkSupabasePassword(email, password);
  if (!user) return fail("wrong_password");
  if (!user.email_confirmed_at) return fail("email_not_confirmed");

  await logAdminEvent({ actor: email, action: "auth.login", target: email, headers });

  return {
    id: user.id,
    email,
    name: admin.name || user.user_metadata?.full_name || user.user_metadata?.name || email,
    role: admin.role,
    sessionVersion: admin.sessionVersion
  };
}

const providers = [
  CredentialsProvider({
    id: PASSWORD_PROVIDER_ID,
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" }
    },
    authorize: authorizeWithPassword
  })
];

if (isGoogleLoginConfigured()) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET
    })
  );
}

export const authOptions = {
  providers,
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS
  },
  pages: {
    signIn: "/admin/login",
    error: "/admin/login"
  },
  callbacks: {
    async signIn({ user }) {
      return Boolean(await getAdmin(user?.email));
    },
    async jwt({ token, user }) {
      if (user) {
        // First call after sign-in: stamp the admin's current session version.
        const admin = await getAdmin(user.email);
        token.email = normalizeEmail(user.email);
        token.role = admin?.role || "admin";
        token.sv = admin?.sessionVersion || 1;
      }
      return token;
    },
    async session({ session, token }) {
      if (!session?.user) {
        return session;
      }
      session.user.email = normalizeEmail(token?.email || session.user.email);
      session.user.role = token?.role || "admin";
      session.sv = token?.sv || 1;
      return session;
    }
  }
};
