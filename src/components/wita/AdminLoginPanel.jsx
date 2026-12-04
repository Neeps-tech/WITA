"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { AuthCard, AuthMessage } from "@/components/admin/AuthCard";

const PASSWORD_PROVIDER_ID = "supabase-password";

function messageForError(code) {
  if (!code) return "";
  if (code === "CredentialsSignin") return "Incorrect email or password.";
  if (code === "TooManyAttempts") return "Too many failed attempts. Sign-in is locked for 15 minutes.";
  if (code === "AccessDenied") return "This account is not authorized for the admin portal.";
  if (code === "SessionExpired") return "Your session ended. Please sign in again.";
  return "Sign-in failed. Please try again.";
}

const NOTICES = {
  "password-reset": "Password updated. Sign in with your new password.",
  "password-changed": "Password changed. Sign in again with your new password.",
  "signed-out-everywhere": "You've been signed out on every device.",
  "invite-accepted": "Your password is set. Welcome! Sign in to continue."
};

export default function AdminLoginPanel({
  error,
  notice,
  passwordReady = true,
  googleReady = false,
  bypassEnabled = false
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(messageForError(error));

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");

    const result = await signIn(PASSWORD_PROVIDER_ID, { email, password, redirect: false });

    if (result?.ok && !result.error) {
      router.replace("/admin/dashboard");
      router.refresh();
      return;
    }

    setPassword("");
    setMessage(messageForError(result?.error || "CredentialsSignin"));
    setSubmitting(false);
  }

  const disabled = !passwordReady || submitting;

  return (
    <AuthCard
      title="Sign in"
      subtitle="Use your admin email and password."
      footer={<a href="/">← Back to website</a>}
    >
      {!message && NOTICES[notice] ? <AuthMessage tone="success">{NOTICES[notice]}</AuthMessage> : null}
      <AuthMessage>{message}</AuthMessage>

      {!passwordReady && !bypassEnabled ? (
        <AuthMessage tone="info">
          Sign-in isn&apos;t configured on this server yet. Set <code>SUPABASE_URL</code>,{" "}
          <code>SUPABASE_SERVICE_ROLE_KEY</code> and <code>NEXTAUTH_SECRET</code>.
        </AuthMessage>
      ) : null}

      <form className="adm-form" onSubmit={handleSubmit}>
        <div className="adm-field">
          <label htmlFor="admin-email">Email</label>
          <input
            id="admin-email"
            className="adm-input"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={disabled}
            required
            autoFocus
          />
        </div>
        <div className="adm-field">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <label htmlFor="admin-password">Password</label>
            <a className="adm-link" href="/admin/forgot-password">
              Forgot password?
            </a>
          </div>
          <input
            id="admin-password"
            className="adm-input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={disabled}
            required
          />
        </div>
        <button type="submit" className="adm-btn is-primary" disabled={disabled} style={{ height: 40 }}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>
        {googleReady ? (
          <button
            type="button"
            className="adm-btn"
            onClick={() => signIn("google", { callbackUrl: "/admin/dashboard" })}
            disabled={submitting}
            style={{ height: 40 }}
          >
            Continue with Google
          </button>
        ) : null}
      </form>
    </AuthCard>
  );
}
