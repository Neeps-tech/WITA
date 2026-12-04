"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import { KeyRound, LogOut, Mail, RefreshCw, ScrollText, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { PasswordFields, usePasswordFields } from "@/components/admin/PasswordFields";
import { api } from "@/components/admin/sections";
import {
  Alert,
  Button,
  ConfirmDialog,
  Drawer,
  EmptyState,
  Field,
  IconButton,
  Panel,
  Skeleton,
  cx,
  formatDateTime,
  formatRelative
} from "@/components/admin/ui";

// ---------------------------------------------------------------------------
// Account: change password, sign out everywhere
// ---------------------------------------------------------------------------

export function AccountSection({ Topbar, notify, user }) {
  const [current, setCurrent] = useState("");
  const fields = usePasswordFields(user.email);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmSignout, setConfirmSignout] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [recent, setRecent] = useState(null);

  useEffect(() => {
    if (user.localBypass) return;
    api("/api/admin/audit?action=auth&limit=50")
      .then(({ items = [] }) => setRecent(items.filter((e) => e.target === user.email).slice(0, 8)))
      .catch(() => setRecent([]));
  }, [user.email, user.localBypass]);

  async function changePassword(event) {
    event.preventDefault();
    const problem = fields.problem();
    if (problem) {
      setError(problem);
      return;
    }
    try {
      setSaving(true);
      setError("");
      await api("/api/admin/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: fields.password })
      });
      await signOut({ callbackUrl: "/admin/login?notice=password-changed" });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function signOutEverywhere() {
    try {
      setSigningOut(true);
      await api("/api/admin/account/signout-all", { method: "POST" });
      await signOut({ callbackUrl: "/admin/login?notice=signed-out-everywhere" });
    } catch (err) {
      notify("error", err.message);
      setSigningOut(false);
      setConfirmSignout(false);
    }
  }

  return (
    <>
      <Topbar title="Account" description="Your sign-in and security settings" />
      <div className="adm-content">
        {user.localBypass ? (
          <Alert tone="info">You&apos;re using the local dev bypass, so account settings are disabled.</Alert>
        ) : null}

        <div className="adm-grid is-main-side">
          <Panel title="Change password" description="You'll be signed out everywhere and asked to sign in again.">
            <form className="adm-form" onSubmit={changePassword} style={{ maxWidth: 420 }}>
              {error ? <Alert>{error}</Alert> : null}
              <Field label="Current password" htmlFor="current-password">
                <input
                  id="current-password"
                  className="adm-input"
                  type="password"
                  autoComplete="current-password"
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                  disabled={saving || user.localBypass}
                  required
                />
              </Field>
              <PasswordFields {...fields} disabled={saving || user.localBypass} idPrefix="account" />
              <div>
                <Button type="submit" variant="primary" disabled={saving || user.localBypass}>
                  <KeyRound aria-hidden /> {saving ? "Updating..." : "Update password"}
                </Button>
              </div>
            </form>
          </Panel>

          <div className="adm-grid" style={{ alignContent: "start" }}>
            <Panel title="Profile">
              <dl className="adm-dl">
                <dt>Email</dt>
                <dd>{user.email}</dd>
                <dt>Role</dt>
                <dd>
                  <span className={cx("adm-badge", user.role === "owner" && "is-accent")}>
                    {user.role === "owner" ? "Owner" : "Admin"}
                  </span>
                </dd>
                <dt>Session</dt>
                <dd>Signs out automatically after 8 hours</dd>
              </dl>
            </Panel>

            <Panel title="Sessions" description="Lost a device or signed in somewhere public?">
              <Button onClick={() => setConfirmSignout(true)} disabled={user.localBypass}>
                <LogOut aria-hidden /> Sign out of all devices
              </Button>
            </Panel>
          </div>
        </div>

        {!user.localBypass ? (
          <Panel title="Recent sign-in activity" flush>
            {recent === null ? (
              <div className="adm-panel-body">
                <Skeleton height={60} />
              </div>
            ) : recent.length === 0 ? (
              <EmptyState icon={ShieldCheck} title="No activity recorded yet" />
            ) : (
              <ActivityTable items={recent} compact />
            )}
          </Panel>
        ) : null}
      </div>

      {confirmSignout ? (
        <ConfirmDialog
          title="Sign out of all devices?"
          message="Every session, including this one, will end immediately. You'll need to sign in again."
          confirmLabel={signingOut ? "Signing out..." : "Sign out everywhere"}
          busy={signingOut}
          onConfirm={signOutEverywhere}
          onCancel={() => setConfirmSignout(false)}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Team: admins and owners
// ---------------------------------------------------------------------------

export function TeamSection({ Topbar, notify, user }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [inviting, setInviting] = useState(null);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [busyRemove, setBusyRemove] = useState(false);
  const isOwner = user.role === "owner";

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const payload = await api("/api/admin/team");
      setItems(payload.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function reportEmail(result, email) {
    if (result.emailStatus === "failed") {
      notify("error", `Saved, but the email to ${email} failed: ${result.emailError}`);
    } else {
      notify("success", `Email with a set-password link sent to ${email}.`);
    }
  }

  async function invite() {
    try {
      setSaving(true);
      const result = await api("/api/admin/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(inviting)
      });
      reportEmail(result, inviting.email);
      setInviting(null);
      load();
    } catch (err) {
      notify("error", err.message);
    } finally {
      setSaving(false);
    }
  }

  async function resend(email) {
    try {
      const result = await api("/api/admin/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, resend: true })
      });
      reportEmail(result, email);
    } catch (err) {
      notify("error", err.message);
    }
  }

  async function confirmRemove() {
    try {
      setBusyRemove(true);
      await api(`/api/admin/team?email=${encodeURIComponent(removing.email)}`, { method: "DELETE" });
      notify("success", `${removing.email} no longer has admin access.`);
      setRemoving(null);
      load();
    } catch (err) {
      notify("error", err.message);
    } finally {
      setBusyRemove(false);
    }
  }

  return (
    <>
      <Topbar
        title="Team"
        description="People who can sign in to this admin"
        actions={
          isOwner ? (
            <Button variant="primary" onClick={() => setInviting({ email: "", name: "", role: "admin" })}>
              <UserPlus aria-hidden /> Invite admin
            </Button>
          ) : null
        }
      />
      <div className="adm-content">
        {error ? <Alert>{error}</Alert> : null}
        {!isOwner ? <Alert tone="info">Only owners can invite or remove admins.</Alert> : null}
        <Panel flush>
          {loading ? (
            <div className="adm-panel-body">
              <Skeleton height={80} />
            </div>
          ) : items.length === 0 ? (
            <EmptyState icon={Users} title="No admins yet" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Role</th>
                    <th className="adm-hide-sm">Added</th>
                    <th className="is-actions">
                      <span className="adm-sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((m) => (
                    <tr key={m.email}>
                      <td>
                        <div className="adm-cell-title">
                          {m.name || m.email}
                          {m.email === user.email ? <span className="adm-badge" style={{ marginLeft: 8 }}>You</span> : null}
                        </div>
                        {m.name ? <div className="adm-cell-sub">{m.email}</div> : null}
                      </td>
                      <td>
                        <span className={cx("adm-badge", m.role === "owner" && "is-accent")}>
                          {m.role === "owner" ? "Owner" : "Admin"}
                        </span>
                      </td>
                      <td className="adm-hide-sm adm-muted">
                        {m.source === "env" ? "Site config" : m.createdAt ? formatRelative(m.createdAt) : "-"}
                        {m.invitedBy ? ` · by ${m.invitedBy}` : ""}
                      </td>
                      <td className="is-actions">
                        {isOwner && m.email !== user.email ? (
                          <>
                            <IconButton label="Re-send set-password email" onClick={() => resend(m.email)}>
                              <Mail aria-hidden />
                            </IconButton>
                            {m.source !== "env" ? (
                              <IconButton label="Remove access" danger onClick={() => setRemoving(m)}>
                                <Trash2 aria-hidden />
                              </IconButton>
                            ) : null}
                          </>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <p className="adm-muted" style={{ fontSize: 13, margin: 0 }}>
          Owners listed in the site configuration (<code>WITA_ADMIN_EMAILS</code>) can only be changed there. Removing
          an admin signs them out immediately.
        </p>
      </div>

      {inviting ? (
        <Drawer
          title="Invite admin"
          onClose={() => !saving && setInviting(null)}
          onSubmit={invite}
          footer={
            <>
              <Button onClick={() => setInviting(null)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Sending..." : "Send invite"}
              </Button>
            </>
          }
        >
          <div className="adm-form">
            <Field label="Email" htmlFor="invite-email" hint="They'll get an email with a link to set their password.">
              <input
                id="invite-email"
                className="adm-input"
                type="email"
                value={inviting.email}
                onChange={(e) => setInviting((c) => ({ ...c, email: e.target.value }))}
                required
              />
            </Field>
            <Field label="Name (optional)" htmlFor="invite-name">
              <input
                id="invite-name"
                className="adm-input"
                value={inviting.name}
                onChange={(e) => setInviting((c) => ({ ...c, name: e.target.value }))}
                maxLength={120}
              />
            </Field>
            <Field label="Role" htmlFor="invite-role" hint="Owners can also invite and remove admins.">
              <select
                id="invite-role"
                className="adm-select"
                value={inviting.role}
                onChange={(e) => setInviting((c) => ({ ...c, role: e.target.value }))}
              >
                <option value="admin">Admin</option>
                <option value="owner">Owner</option>
              </select>
            </Field>
          </div>
        </Drawer>
      ) : null}

      {removing ? (
        <ConfirmDialog
          title="Remove admin access?"
          message={`${removing.email} will be signed out immediately and won't be able to sign in to the admin.`}
          confirmLabel="Remove access"
          busy={busyRemove}
          onConfirm={confirmRemove}
          onCancel={() => setRemoving(null)}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Activity log
// ---------------------------------------------------------------------------

const ACTION_LABELS = {
  "auth.login": "Signed in",
  "auth.login_failed": "Failed sign-in",
  "auth.login_blocked": "Sign-in blocked (too many attempts)",
  "auth.reset_requested": "Requested password reset",
  "auth.reset_ignored": "Password reset ignored",
  "auth.reset_denied": "Password reset denied",
  "auth.password_reset": "Reset password",
  "auth.password_changed": "Changed password",
  "auth.invite_accepted": "Accepted invite",
  "auth.signed_out_everywhere": "Signed out everywhere",
  "team.admin_added": "Invited admin",
  "team.invite_resent": "Re-sent invite",
  "team.admin_removed": "Removed admin",
  "news.created": "Published article",
  "news.updated": "Edited article",
  "news.deleted": "Deleted article",
  "events.created": "Created event",
  "events.updated": "Edited event",
  "events.deleted": "Deleted event",
  "gallery.uploaded": "Uploaded image",
  "gallery.deleted": "Deleted image"
};

const FILTERS = [
  { key: "", label: "All" },
  { key: "auth", label: "Sign-ins & security" },
  { key: "team", label: "Team" },
  { key: "news", label: "News" },
  { key: "events", label: "Events" },
  { key: "gallery", label: "Gallery" }
];

function isWarning(action) {
  return /failed|blocked|denied/.test(action);
}

function describeDevice(ua = "") {
  const browser = /edg\//i.test(ua) ? "Edge" : /firefox/i.test(ua) ? "Firefox" : /chrome|crios/i.test(ua) ? "Chrome" : /safari/i.test(ua) ? "Safari" : "";
  const os = /iphone|ipad/i.test(ua) ? "iOS" : /android/i.test(ua) ? "Android" : /mac os/i.test(ua) ? "macOS" : /windows/i.test(ua) ? "Windows" : /linux/i.test(ua) ? "Linux" : "";
  return [browser, os].filter(Boolean).join(" on ") || "";
}

function ActivityTable({ items, compact = false }) {
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            <th>Event</th>
            {!compact ? <th>By</th> : null}
            <th className="adm-hide-sm">Device / IP</th>
            <th>When</th>
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <tr key={e.id}>
              <td>
                <div className="adm-cell-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {isWarning(e.action) ? <span className="adm-dot is-bad" aria-hidden /> : <span className="adm-dot" aria-hidden />}
                  {ACTION_LABELS[e.action] || e.action}
                </div>
                {e.target && e.target !== e.actor ? <div className="adm-cell-sub">{e.target}</div> : null}
                {e.details?.reason ? <div className="adm-cell-sub">Reason: {String(e.details.reason).replace(/_/g, " ")}</div> : null}
              </td>
              {!compact ? <td className="adm-muted">{e.actor || "-"}</td> : null}
              <td className="adm-hide-sm adm-muted">
                {describeDevice(e.userAgent) || "-"}
                {e.ip ? <div className="adm-cell-sub">{e.ip}</div> : null}
              </td>
              <td className="adm-muted" title={formatDateTime(e.createdAt)} style={{ whiteSpace: "nowrap" }}>
                {formatRelative(e.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ActivitySection({ Topbar }) {
  const [filter, setFilter] = useState("");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const payload = await api(`/api/admin/audit?limit=300${filter ? `&action=${filter}` : ""}`);
      setItems(payload.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const failedRecently = useMemo(
    () => items.filter((e) => isWarning(e.action) && Date.now() - new Date(e.createdAt).getTime() < 86400000).length,
    [items]
  );

  return (
    <>
      <Topbar
        title="Activity log"
        description="Sign-ins, security events and content changes"
        actions={
          <IconButton label="Refresh" onClick={load}>
            <RefreshCw aria-hidden />
          </IconButton>
        }
      />
      <div className="adm-content">
        <div className="adm-segmented" role="tablist" aria-label="Filter activity" style={{ justifySelf: "start", flexWrap: "wrap" }}>
          {FILTERS.map((f) => (
            <button
              key={f.key || "all"}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              className={cx(filter === f.key && "is-active")}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
        {error ? <Alert>{error}</Alert> : null}
        {!filter && failedRecently > 0 ? (
          <Alert tone="info">
            {failedRecently} failed or blocked sign-in {failedRecently === 1 ? "attempt" : "attempts"} in the last 24 hours.
          </Alert>
        ) : null}
        <Panel flush>
          {loading ? (
            <div className="adm-panel-body">
              <Skeleton height={120} />
            </div>
          ) : items.length === 0 ? (
            <EmptyState icon={ScrollText} title="No activity yet" />
          ) : (
            <ActivityTable items={items} />
          )}
        </Panel>
        <p className="adm-muted" style={{ fontSize: 13, margin: 0 }}>
          Showing the latest {items.length} events. IP addresses are kept here for security only.
        </p>
      </div>
    </>
  );
}
