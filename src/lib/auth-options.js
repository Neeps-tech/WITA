import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase";

// Admin sign-in uses Supabase Auth email + password. An admin must:
//   1. exist as a confirmed user in Supabase (Authentication -> Users), and
//   2. be listed in WITA_ADMIN_EMAILS.
// next-auth keeps the session (a signed JWT cookie), so route protection is unchanged.
// Google sign-in is only offered when GOOGLE_CLIENT_ID/SECRET are set.

export const PASSWORD_PROVIDER_ID = "supabase-password";

function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isRealValue(value) {
  return Boolean(value) && !value.startsWith("replace-with-");
}

export function getAdminAllowlist() {
  const raw = process.env.WITA_ADMIN_EMAILS || "";
  return raw
    .split(",")
    .map((email) => normalizeEmail(email))
    .filter(Boolean);
}

export function isAdminEmail(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    return false;
  }
  return getAdminAllowlist().includes(normalized);
}

export function isGoogleLoginConfigured() {
  return isRealValue(process.env.GOOGLE_CLIENT_ID) && isRealValue(process.env.GOOGLE_CLIENT_SECRET);
}

export function isPasswordLoginConfigured() {
  return isSupabaseConfigured() && isRealValue(process.env.NEXTAUTH_SECRET);
}

async function verifySupabasePassword(credentials) {
  const email = normalizeEmail(credentials?.email);
  const password = typeof credentials?.password === "string" ? credentials.password : "";

  if (!email || !password || password.length > 256 || !isAdminEmail(email)) {
    return null;
  }
  if (!isSupabaseConfigured()) {
    return null;
  }

  // A throwaway client: we only need Supabase to check the password, not to keep a session.
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data?.user) {
    return null;
  }

  // Revoke the Supabase session right away; next-auth holds the admin session instead.
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});

  const user = data.user;
  if (!user.email_confirmed_at || !isAdminEmail(user.email)) {
    return null;
  }

  return {
    id: user.id,
    email: normalizeEmail(user.email),
    name: user.user_metadata?.full_name || user.user_metadata?.name || normalizeEmail(user.email)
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
    authorize: verifySupabasePassword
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
    maxAge: 8 * 60 * 60 // admins sign in again after 8 hours
  },
  pages: {
    signIn: "/admin/login",
    error: "/admin/login"
  },
  callbacks: {
    async signIn({ user }) {
      return isAdminEmail(user?.email);
    },
    async session({ session }) {
      if (!session?.user) {
        return session;
      }

      const email = normalizeEmail(session.user.email);
      session.user.email = email;
      session.user.isAdmin = isAdminEmail(email);
      return session;
    }
  }
};
