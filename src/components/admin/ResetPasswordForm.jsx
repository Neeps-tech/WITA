"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthCard, AuthMessage } from "@/components/admin/AuthCard";
import { PasswordFields, usePasswordFields } from "@/components/admin/PasswordFields";

// Landing page for Supabase password-reset and invite emails.
// Supabase puts a one-time access token in the URL hash; we send it to our server,
// which verifies it and sets the new password. The token is removed from the URL at once.
export default function ResetPasswordForm() {
  const router = useRouter();
  const [token, setToken] = useState(null);
  const [kind, setKind] = useState("recovery");
  const [linkError, setLinkError] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fields = usePasswordFields();

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const errorDescription = params.get("error_description") || query.get("error_description");
    const accessToken = params.get("access_token");
    const type = params.get("type") || "recovery";

    // Don't leave the token in the address bar or browser history.
    window.history.replaceState(null, "", window.location.pathname);

    if (errorDescription) {
      setLinkError(
        /expired|invalid/i.test(errorDescription)
          ? "This link has expired or was already used. Request a new one."
          : errorDescription
      );
    } else if (!accessToken) {
      setLinkError("This page needs the link from your email. Request a new reset link if you need one.");
    } else {
      setToken(accessToken);
      setKind(type === "invite" ? "invite" : "recovery");
    }
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = fields.problem();
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/admin/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken: token, password: fields.password, kind })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Couldn't set the password.");
      router.replace(`/admin/login?notice=${kind === "invite" ? "invite-accepted" : "password-reset"}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  const isInvite = kind === "invite";

  return (
    <AuthCard
      title={isInvite ? "Set up your account" : "Choose a new password"}
      subtitle={isInvite ? "You've been invited to the WITA admin. Choose a password to finish." : undefined}
      footer={<a href={linkError ? "/admin/forgot-password" : "/admin/login"}>{linkError ? "Request a new link" : "← Back to sign in"}</a>}
    >
      <AuthMessage>{linkError || error}</AuthMessage>
      {token ? (
        <form className="adm-form" onSubmit={handleSubmit}>
          <PasswordFields {...fields} disabled={submitting} />
          <button type="submit" className="adm-btn is-primary" disabled={submitting} style={{ height: 40 }}>
            {submitting ? "Saving..." : isInvite ? "Set password" : "Update password"}
          </button>
        </form>
      ) : null}
    </AuthCard>
  );
}
