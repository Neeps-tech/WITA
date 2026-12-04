"use client";

import { useState } from "react";
import { AuthCard, AuthMessage } from "@/components/admin/AuthCard";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/admin/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Something went wrong.");
      setSent(payload.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Reset your password"
      subtitle="Enter your admin email and we'll send you a link to choose a new password."
      footer={<a href="/admin/login">← Back to sign in</a>}
    >
      <AuthMessage>{error}</AuthMessage>
      {sent ? (
        <>
          <AuthMessage tone="success">{sent}</AuthMessage>
          <p className="adm-muted" style={{ margin: 0, fontSize: 13 }}>
            The link works once and expires after an hour. Didn&apos;t get it? Wait a minute and try again.
          </p>
        </>
      ) : (
        <form className="adm-form" onSubmit={handleSubmit}>
          <div className="adm-field">
            <label htmlFor="forgot-email">Email</label>
            <input
              id="forgot-email"
              className="adm-input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
              required
              autoFocus
            />
          </div>
          <button type="submit" className="adm-btn is-primary" disabled={submitting} style={{ height: 40 }}>
            {submitting ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
