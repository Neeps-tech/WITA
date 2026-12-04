"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { AlertTriangle } from "lucide-react";

const PASSWORD_PROVIDER_ID = "supabase-password";

function messageForError(code) {
  if (!code) return "";
  if (code === "CredentialsSignin") return "Incorrect email or password.";
  if (code === "AccessDenied") return "This account is not authorized for the admin portal.";
  return "Sign-in failed. Please try again.";
}

export default function AdminLoginPanel({
  error,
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
    <main className="adm-login">
      <div className="adm-panel adm-login-card">
        <div className="adm-login-brand">
          <img src="/images/wita-logo.png" alt="" />
          <div>
            <strong>WITA Admin</strong>
            <span>Women In Tourism Africa</span>
          </div>
        </div>

        <h1>Sign in</h1>
        <p>Use your admin email and password.</p>

        {message ? (
          <div className="adm-alert" role="alert">
            <AlertTriangle aria-hidden />
            <div>{message}</div>
          </div>
        ) : null}

        {!passwordReady && !bypassEnabled ? (
          <div className="adm-alert is-info">
            <AlertTriangle aria-hidden />
            <div>
              Sign-in isn&apos;t configured on this server yet. Set <code>SUPABASE_URL</code>,{" "}
              <code>SUPABASE_SERVICE_ROLE_KEY</code> and <code>NEXTAUTH_SECRET</code>.
            </div>
          </div>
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
            <label htmlFor="admin-password">Password</label>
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

        <p className="adm-login-foot">
          <a href="/">← Back to website</a>
        </p>
      </div>
    </main>
  );
}
