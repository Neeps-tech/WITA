"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Images,
  Inbox,
  Layers,
  Mail,
  MousePointerClick,
  Newspaper,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  XCircle
} from "lucide-react";
import TrafficChart from "@/components/admin/TrafficChart";
import {
  Alert,
  BarList,
  Button,
  ConfirmDialog,
  Drawer,
  EmptyState,
  Field,
  IconButton,
  Panel,
  Skeleton,
  StatTile,
  cx,
  formatDateTime,
  formatNumber,
  formatRelative
} from "@/components/admin/ui";

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

export async function api(url, options) {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (response.status === 401) {
    window.location.href = "/admin/login";
    throw new Error("Your session has expired. Please sign in again.");
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }
  return payload;
}

function useCollection(url) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const payload = await api(url);
      setItems(Array.isArray(payload.items) ? payload.items : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    load();
  }, [load]);

  return { items, loading, error, load };
}

function downloadCsv(filename, rows) {
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = rows.map((row) => row.map(escape).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <label className="adm-search">
      <Search aria-hidden />
      <span className="adm-sr-only">{placeholder}</span>
      <input type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function TableSkeleton({ rows = 4 }) {
  return (
    <div className="adm-panel-body" style={{ display: "grid", gap: 14 }}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={18} width={`${90 - i * 12}%`} />
      ))}
    </div>
  );
}

const regionNames = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["en"], { type: "region" }) : null;

function countryLabel(code) {
  if (!code || code.length !== 2) return code;
  try {
    return `${regionNames?.of(code) || code}`;
  } catch {
    return code;
  }
}

// Dates are handled as local calendar days (YYYY-MM-DD) so no timezone shifts creep in.
function localYmd(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const today = () => localYmd(new Date());

function toInputDate(display) {
  // "January 11, 2025" parses as local midnight, so read it back with local getters.
  const parsed = new Date(display);
  return Number.isNaN(parsed.getTime()) ? "" : localYmd(parsed);
}

function toDisplayDate(inputDate) {
  if (!inputDate) return "";
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${inputDate}T00:00:00Z`)
  );
}

// ---------------------------------------------------------------------------
// Overview (analytics)
// ---------------------------------------------------------------------------

const RANGES = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" }
];

export function OverviewSection({ Topbar, goTo }) {
  const [range, setRange] = useState("30d");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const messages = useCollection("/api/contact-messages");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      setReport(await api(`/api/admin/analytics?range=${range}`));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const t = report?.totals;
  const periodLabel = `vs prior ${RANGES.find((r) => r.key === range)?.label}`;
  const noTraffic = report && report.totals.pageviews.value === 0;

  return (
    <>
      <Topbar
        title="Overview"
        description="Website traffic and engagement"
        actions={
          <>
            <div className="adm-segmented" role="tablist" aria-label="Date range">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  role="tab"
                  aria-selected={range === r.key}
                  className={cx(range === r.key && "is-active")}
                  onClick={() => setRange(r.key)}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <IconButton label="Refresh" onClick={load}>
              <RefreshCw aria-hidden />
            </IconButton>
          </>
        }
      />
      <div className="adm-content">
        {error ? <Alert>{error}</Alert> : null}
        {noTraffic ? (
          <Alert tone="info">
            No visits recorded in this period yet. Analytics started when this version was deployed; numbers fill in as
            people visit the public site (admin pages and bots aren&apos;t counted).
          </Alert>
        ) : null}

        <div className="adm-grid is-stats">
          {loading && !report
            ? Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="adm-panel adm-stat">
                  <Skeleton height={14} width="50%" />
                  <Skeleton height={28} width="40%" />
                  <Skeleton height={12} width="70%" />
                </div>
              ))
            : t && (
                <>
                  <StatTile icon={Users} label="Visitors" value={formatNumber(t.visitors.value)} change={t.visitors.change} foot={periodLabel} />
                  <StatTile icon={Eye} label="Page views" value={formatNumber(t.pageviews.value)} change={t.pageviews.change} foot={periodLabel} />
                  <StatTile icon={Layers} label="Views per visitor" value={t.viewsPerVisitor.value} change={t.viewsPerVisitor.change} foot={periodLabel} />
                  <StatTile icon={Inbox} label="Messages" value={formatNumber(t.messages.value)} change={t.messages.change} foot={periodLabel} />
                  <StatTile icon={Mail} label="Sign-ups" value={formatNumber(t.signups.value)} change={t.signups.change} foot={periodLabel} />
                  <StatTile
                    icon={MousePointerClick}
                    label="Conversion rate"
                    value={t.conversionRate.value}
                    suffix="%"
                    change={t.conversionRate.change}
                    foot="of visitors"
                  />
                </>
              )}
        </div>

        <Panel title="Traffic" description="Daily unique visitors and page views">
          {report ? <TrafficChart series={report.series} /> : <Skeleton height={260} />}
        </Panel>

        <div className="adm-grid is-2">
          <Panel title="Top pages">
            {report ? <BarList items={report.topPages} labelHeader="Page" /> : <Skeleton height={160} />}
          </Panel>
          <Panel title="Top sources" description="Sites that sent visitors">
            {report ? <BarList items={report.referrers} labelHeader="Source" valueHeader="Visits" /> : <Skeleton height={160} />}
          </Panel>
        </div>

        <div className="adm-grid is-3">
          <Panel title="Countries">
            {report ? <BarList items={report.countries} labelHeader="Country" format={countryLabel} /> : <Skeleton height={140} />}
          </Panel>
          <Panel title="Devices">
            {report ? <BarList items={report.devices} labelHeader="Device" /> : <Skeleton height={140} />}
          </Panel>
          <Panel title="Browsers">
            {report ? <BarList items={report.browsers} labelHeader="Browser" /> : <Skeleton height={140} />}
          </Panel>
        </div>

        <Panel
          title="Latest messages"
          flush
          actions={
            <Button size="sm" onClick={() => goTo("messages")}>
              View all
            </Button>
          }
        >
          {messages.loading ? (
            <TableSkeleton rows={3} />
          ) : messages.items.length === 0 ? (
            <EmptyState title="No messages yet">Contact form submissions will appear here.</EmptyState>
          ) : (
            messages.items.slice(0, 4).map((item) => (
              <article key={item.id} className="adm-message">
                <div className="adm-message-head">
                  <strong>{item.fullName}</strong>
                  <span className="adm-muted">{item.email}</span>
                  <time dateTime={item.createdAt}>{formatRelative(item.createdAt)}</time>
                </div>
                <p className="adm-message-body is-clamped">{item.message}</p>
              </article>
            ))
          )}
        </Panel>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

export function MessagesSection({ Topbar, notify }) {
  const { items, loading, error, load } = useCollection("/api/contact-messages");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(() => new Set());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((m) =>
      [m.fullName, m.email, m.organization, m.message].some((v) => (v || "").toLowerCase().includes(q))
    );
  }, [items, query]);

  function exportCsv() {
    downloadCsv(`wita-messages-${today()}.csv`, [
      ["Received", "Name", "Email", "Organization", "Message"],
      ...items.map((m) => [m.createdAt, m.fullName, m.email, m.organization, m.message])
    ]);
    notify("success", `Exported ${items.length} messages.`);
  }

  return (
    <>
      <Topbar
        title="Messages"
        description={loading ? "Contact form submissions" : `${formatNumber(items.length)} contact form submissions`}
        actions={
          <>
            <SearchBox value={query} onChange={setQuery} placeholder="Search messages" />
            <Button onClick={exportCsv} disabled={!items.length}>
              <Download aria-hidden /> Export CSV
            </Button>
            <IconButton label="Refresh" onClick={load}>
              <RefreshCw aria-hidden />
            </IconButton>
          </>
        }
      />
      <div className="adm-content">
        {error ? <Alert>{error}</Alert> : null}
        <Panel flush>
          {loading ? (
            <TableSkeleton />
          ) : filtered.length === 0 ? (
            <EmptyState title={query ? "No matching messages" : "No messages yet"}>
              {query ? "Try a different search." : "Submissions from the Contact page will appear here."}
            </EmptyState>
          ) : (
            filtered.map((m) => {
              const isOpen = expanded.has(m.id);
              return (
                <article key={m.id} className="adm-message">
                  <div className="adm-message-head">
                    <strong>{m.fullName}</strong>
                    <span className="adm-muted">{m.email}</span>
                    {m.organization ? <span className="adm-badge">{m.organization}</span> : null}
                    <time dateTime={m.createdAt} title={formatDateTime(m.createdAt)}>
                      {formatRelative(m.createdAt)}
                    </time>
                  </div>
                  <p className={cx("adm-message-body", !isOpen && "is-clamped")}>{m.message}</p>
                  <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                    <a
                      className="adm-btn is-sm"
                      href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message to Women In Tourism Africa")}`}
                    >
                      <Mail aria-hidden /> Reply
                    </a>
                    {m.message.length > 160 ? (
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() =>
                          setExpanded((current) => {
                            const next = new Set(current);
                            if (next.has(m.id)) next.delete(m.id);
                            else next.add(m.id);
                            return next;
                          })
                        }
                      >
                        {isOpen ? "Show less" : "Show full message"}
                      </Button>
                    ) : null}
                  </div>
                </article>
              );
            })
          )}
        </Panel>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Subscribers
// ---------------------------------------------------------------------------

export function SubscribersSection({ Topbar, notify }) {
  const { items, loading, error, load } = useCollection("/api/newsletter-subscribers");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((s) => s.email.toLowerCase().includes(q)) : items;
  }, [items, query]);

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(items.map((s) => s.email).join(", "));
      notify("success", `Copied ${items.length} email addresses.`);
    } catch {
      notify("error", "Couldn't access the clipboard.");
    }
  }

  return (
    <>
      <Topbar
        title="Subscribers"
        description={loading ? "Newsletter sign-ups" : `${formatNumber(items.length)} newsletter subscribers`}
        actions={
          <>
            <SearchBox value={query} onChange={setQuery} placeholder="Search emails" />
            <Button onClick={copyAll} disabled={!items.length}>
              <Copy aria-hidden /> Copy emails
            </Button>
            <Button
              onClick={() => {
                downloadCsv(`wita-subscribers-${today()}.csv`, [
                  ["Email", "Joined", "Source"],
                  ...items.map((s) => [s.email, s.createdAt, s.source])
                ]);
                notify("success", `Exported ${items.length} subscribers.`);
              }}
              disabled={!items.length}
            >
              <Download aria-hidden /> Export CSV
            </Button>
            <IconButton label="Refresh" onClick={load}>
              <RefreshCw aria-hidden />
            </IconButton>
          </>
        }
      />
      <div className="adm-content">
        {error ? <Alert>{error}</Alert> : null}
        <Panel flush>
          {loading ? (
            <TableSkeleton />
          ) : filtered.length === 0 ? (
            <EmptyState icon={Users} title={query ? "No matching subscribers" : "No subscribers yet"}>
              {query ? "Try a different search." : "Newsletter sign-ups from the website will appear here."}
            </EmptyState>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th className="adm-hide-sm">Source</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s) => (
                    <tr key={s.id}>
                      <td className="adm-cell-title">{s.email}</td>
                      <td className="adm-hide-sm">
                        <span className="adm-badge">{s.source || "website"}</span>
                      </td>
                      <td className="adm-muted" title={formatDateTime(s.createdAt)}>
                        {formatRelative(s.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// News
// ---------------------------------------------------------------------------

const emptyNews = { date: "", category: "", title: "", summary: "", excerpt: "" };

export function NewsSection({ Topbar, notify }) {
  const { items, loading, error, load } = useCollection("/api/news");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null); // { id?, form }
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? items.filter((n) => [n.title, n.category, n.summary].some((v) => (v || "").toLowerCase().includes(q)))
      : items;
  }, [items, query]);

  const categories = useMemo(() => [...new Set(items.map((n) => n.category).filter(Boolean))], [items]);

  function openNew() {
    setEditing({ form: { ...emptyNews, date: today() } });
  }

  function openEdit(item) {
    setEditing({
      id: item.id,
      form: {
        date: toInputDate(item.date),
        category: item.category || "",
        title: item.title || "",
        summary: item.summary || "",
        excerpt: item.excerpt || ""
      }
    });
  }

  async function save() {
    const payload = { ...editing.form, date: toDisplayDate(editing.form.date) };
    try {
      setSaving(true);
      if (editing.id) {
        await api(`/api/news/${editing.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        notify("success", "Article updated.");
      } else {
        await api("/api/news", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        notify("success", "Article published.");
      }
      setEditing(null);
      load();
    } catch (err) {
      notify("error", err.message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    try {
      setBusyDelete(true);
      await api(`/api/news/${deleting.id}`, { method: "DELETE" });
      notify("success", "Article deleted.");
      setDeleting(null);
      load();
    } catch (err) {
      notify("error", err.message);
    } finally {
      setBusyDelete(false);
    }
  }

  const set = (key) => (event) =>
    setEditing((current) => ({ ...current, form: { ...current.form, [key]: event.target.value } }));

  return (
    <>
      <Topbar
        title="News"
        description={loading ? "Articles on the News page" : `${items.length} published articles`}
        actions={
          <>
            <SearchBox value={query} onChange={setQuery} placeholder="Search articles" />
            <Button variant="primary" onClick={openNew}>
              <Plus aria-hidden /> New article
            </Button>
          </>
        }
      />
      <div className="adm-content">
        {error ? <Alert>{error}</Alert> : null}
        <Panel flush>
          {loading ? (
            <TableSkeleton />
          ) : filtered.length === 0 ? (
            <EmptyState icon={Newspaper} title={query ? "No matching articles" : "No articles yet"}>
              {query ? "Try a different search." : "Publish your first article with “New article”."}
            </EmptyState>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Article</th>
                    <th className="adm-hide-sm">Category</th>
                    <th className="adm-hide-sm">Date</th>
                    <th className="is-actions">
                      <span className="adm-sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((n) => (
                    <tr key={n.id}>
                      <td>
                        <div className="adm-cell-title">{n.title}</div>
                        <div className="adm-cell-sub">{n.summary}</div>
                      </td>
                      <td className="adm-hide-sm">
                        <span className="adm-badge is-accent">{n.category}</span>
                      </td>
                      <td className="adm-hide-sm adm-muted" style={{ whiteSpace: "nowrap" }}>
                        {n.date}
                      </td>
                      <td className="is-actions">
                        <a className="adm-icon-btn" href={`/news/${n.slug}`} target="_blank" rel="noreferrer" title="View on site" aria-label="View on site">
                          <Eye aria-hidden />
                        </a>
                        <IconButton label="Edit" onClick={() => openEdit(n)}>
                          <Pencil aria-hidden />
                        </IconButton>
                        <IconButton label="Delete" danger onClick={() => setDeleting(n)}>
                          <Trash2 aria-hidden />
                        </IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {editing ? (
        <Drawer
          title={editing.id ? "Edit article" : "New article"}
          onClose={() => !saving && setEditing(null)}
          onSubmit={save}
          footer={
            <>
              <Button onClick={() => setEditing(null)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving..." : editing.id ? "Save changes" : "Publish"}
              </Button>
            </>
          }
        >
          <div className="adm-form">
            <Field label="Title" htmlFor="news-title">
              <input id="news-title" className="adm-input" value={editing.form.title} onChange={set("title")} required maxLength={200} />
            </Field>
            <div className="adm-form-row">
              <Field label="Category" htmlFor="news-category">
                <input
                  id="news-category"
                  className="adm-input"
                  value={editing.form.category}
                  onChange={set("category")}
                  list="news-categories"
                  placeholder="General"
                />
                <datalist id="news-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
              <Field label="Date" htmlFor="news-date">
                <input id="news-date" type="date" className="adm-input" value={editing.form.date} onChange={set("date")} />
              </Field>
            </div>
            <Field label="Summary" htmlFor="news-summary" hint="Shown on the News page and at the top of the article.">
              <textarea id="news-summary" className="adm-textarea" value={editing.form.summary} onChange={set("summary")} required rows={4} />
            </Field>
            <Field label="More details" htmlFor="news-excerpt" hint="Optional second paragraph.">
              <textarea id="news-excerpt" className="adm-textarea" value={editing.form.excerpt} onChange={set("excerpt")} rows={4} />
            </Field>
          </div>
        </Drawer>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title="Delete article?"
          message={`“${deleting.title}” will be removed from the website. This can't be undone.`}
          busy={busyDelete}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const emptyEvent = { day: "", month: "Jan", title: "", schedule: "", venue: "" };

export function EventsSection({ Topbar, notify }) {
  const { items, loading, error, load } = useCollection("/api/events");
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const set = (key) => (event) =>
    setEditing((current) => ({ ...current, form: { ...current.form, [key]: event.target.value } }));

  async function save() {
    try {
      setSaving(true);
      const body = JSON.stringify(editing.form);
      const headers = { "Content-Type": "application/json" };
      if (editing.id) {
        await api(`/api/events/${editing.id}`, { method: "PUT", headers, body });
        notify("success", "Event updated.");
      } else {
        await api("/api/events", { method: "POST", headers, body });
        notify("success", "Event created.");
      }
      setEditing(null);
      load();
    } catch (err) {
      notify("error", err.message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    try {
      setBusyDelete(true);
      await api(`/api/events/${deleting.id}`, { method: "DELETE" });
      notify("success", "Event deleted.");
      setDeleting(null);
      load();
    } catch (err) {
      notify("error", err.message);
    } finally {
      setBusyDelete(false);
    }
  }

  return (
    <>
      <Topbar
        title="Events"
        description={loading ? "Events on the Events page" : `${items.length} events`}
        actions={
          <Button variant="primary" onClick={() => setEditing({ form: { ...emptyEvent, month: MONTHS[new Date().getMonth()] } })}>
            <Plus aria-hidden /> New event
          </Button>
        }
      />
      <div className="adm-content">
        {error ? <Alert>{error}</Alert> : null}
        <Panel flush>
          {loading ? (
            <TableSkeleton />
          ) : items.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No events yet">
              Add one with “New event”.
            </EmptyState>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>Date</th>
                    <th>Event</th>
                    <th className="adm-hide-sm">Venue</th>
                    <th className="is-actions">
                      <span className="adm-sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <span className="adm-date-chip">
                          <b>{e.day}</b>
                          <span>{e.month}</span>
                        </span>
                      </td>
                      <td>
                        <div className="adm-cell-title">{e.title}</div>
                        <div className="adm-cell-sub">{e.schedule}</div>
                      </td>
                      <td className="adm-hide-sm adm-muted">{e.venue}</td>
                      <td className="is-actions">
                        <IconButton
                          label="Edit"
                          onClick={() =>
                            setEditing({
                              id: e.id,
                              form: { day: e.day, month: e.month, title: e.title, schedule: e.schedule, venue: e.venue }
                            })
                          }
                        >
                          <Pencil aria-hidden />
                        </IconButton>
                        <IconButton label="Delete" danger onClick={() => setDeleting(e)}>
                          <Trash2 aria-hidden />
                        </IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {editing ? (
        <Drawer
          title={editing.id ? "Edit event" : "New event"}
          onClose={() => !saving && setEditing(null)}
          onSubmit={save}
          footer={
            <>
              <Button onClick={() => setEditing(null)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving..." : editing.id ? "Save changes" : "Create event"}
              </Button>
            </>
          }
        >
          <div className="adm-form">
            <Field label="Event name" htmlFor="event-title">
              <input id="event-title" className="adm-input" value={editing.form.title} onChange={set("title")} required maxLength={200} />
            </Field>
            <div className="adm-form-row">
              <Field label="Day" htmlFor="event-day">
                <input id="event-day" className="adm-input" type="number" min="1" max="31" value={editing.form.day} onChange={set("day")} required />
              </Field>
              <Field label="Month" htmlFor="event-month">
                <select id="event-month" className="adm-select" value={editing.form.month} onChange={set("month")}>
                  {MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Schedule" htmlFor="event-schedule" hint="e.g. 2026-04-11 @ 09:00 AM - 2026-04-11 @ 03:30 PM">
              <input id="event-schedule" className="adm-input" value={editing.form.schedule} onChange={set("schedule")} required />
            </Field>
            <Field label="Venue" htmlFor="event-venue">
              <input id="event-venue" className="adm-input" value={editing.form.venue} onChange={set("venue")} required />
            </Field>
          </div>
        </Drawer>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title="Delete event?"
          message={`“${deleting.title}” will be removed from the Events page. This can't be undone.`}
          busy={busyDelete}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------

const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export function GallerySection({ Topbar, notify }) {
  const { items, loading, error, load } = useCollection("/api/gallery");
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [caption, setCaption] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const fileInput = useRef(null);

  async function upload(files) {
    const list = [...files].filter((f) => ACCEPTED.includes(f.type));
    if (!list.length) {
      notify("error", "Choose a JPG, PNG, WEBP or GIF image.");
      return;
    }
    setUploading(true);
    let done = 0;
    for (const file of list) {
      try {
        if (file.size > 10 * 1024 * 1024) throw new Error(`${file.name} is larger than 10 MB.`);
        const form = new FormData();
        form.append("file", file);
        form.append("caption", caption);
        await api("/api/gallery/upload", { method: "POST", body: form });
        done += 1;
      } catch (err) {
        notify("error", err.message);
      }
    }
    setUploading(false);
    setCaption("");
    if (fileInput.current) fileInput.current.value = "";
    if (done) {
      notify("success", done === 1 ? "Image uploaded." : `${done} images uploaded.`);
      load();
    }
  }

  async function confirmDelete() {
    try {
      setBusyDelete(true);
      await api(`/api/gallery/${deleting.id}`, { method: "DELETE" });
      notify("success", "Image deleted.");
      setDeleting(null);
      load();
    } catch (err) {
      notify("error", err.message);
    } finally {
      setBusyDelete(false);
    }
  }

  return (
    <>
      <Topbar title="Gallery" description={loading ? "Uploaded images" : `${items.length} images`} />
      <div className="adm-content">
        {error ? <Alert>{error}</Alert> : null}
        <Panel title="Upload images" description="JPG, PNG, WEBP or GIF, up to 10 MB each">
          <div className="adm-form">
            <label
              className={cx("adm-dropzone", dragging && "is-dragging")}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                upload(e.dataTransfer.files);
              }}
            >
              <Upload aria-hidden />
              <strong>{uploading ? "Uploading..." : "Drop images here or click to browse"}</strong>
              <span>You can select several at once</span>
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPTED.join(",")}
                multiple
                className="adm-sr-only"
                disabled={uploading}
                onChange={(e) => upload(e.target.files)}
              />
            </label>
            <Field label="Caption (optional)" htmlFor="gallery-caption" hint="Applied to the next upload.">
              <input id="gallery-caption" className="adm-input" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} />
            </Field>
          </div>
        </Panel>

        {loading ? (
          <div className="adm-gallery">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} height={190} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Panel>
            <EmptyState icon={Images} title="No images yet">
              Uploaded images will appear here.
            </EmptyState>
          </Panel>
        ) : (
          <div className="adm-gallery">
            {items.map((img) => (
              <figure key={img.id} className="adm-panel adm-gallery-item" style={{ margin: 0 }}>
                <img src={img.url} alt={img.caption || img.originalName} loading="lazy" />
                <figcaption className="adm-gallery-meta">
                  <div>
                    <p title={img.caption || img.originalName}>{img.caption || img.originalName}</p>
                    <small>{formatRelative(img.createdAt)}</small>
                  </div>
                  <IconButton label="Delete image" danger onClick={() => setDeleting(img)}>
                    <Trash2 aria-hidden />
                  </IconButton>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>

      {deleting ? (
        <ConfirmDialog
          title="Delete image?"
          message="The image will be permanently removed from storage. This can't be undone."
          busy={busyDelete}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// System status
// ---------------------------------------------------------------------------

export function SystemSection({ Topbar }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      setData(await api("/api/admin/health"));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const allUp = data && data.summary.down === 0;

  return (
    <>
      <Topbar
        title="System status"
        description={data ? `Checked ${formatRelative(data.generatedAt)}` : "Backend health checks"}
        actions={
          <Button onClick={load} disabled={loading}>
            <RefreshCw aria-hidden /> {loading ? "Checking..." : "Run checks"}
          </Button>
        }
      />
      <div className="adm-content">
        {error ? <Alert>{error}</Alert> : null}
        {data ? (
          <div className={cx("adm-alert", allUp && "is-info")} style={allUp ? { borderColor: "#abefc6", background: "var(--adm-good-soft)", color: "var(--adm-good)" } : undefined}>
            {allUp ? <CheckCircle2 aria-hidden /> : <XCircle aria-hidden />}
            <div>
              {allUp
                ? `All systems operational — ${data.summary.up} of ${data.summary.total} checks passing.`
                : `${data.summary.down} of ${data.summary.total} checks need attention.`}
            </div>
          </div>
        ) : null}
        <Panel flush>
          {loading && !data ? (
            <TableSkeleton rows={6} />
          ) : (
            data?.checks.map((check) => (
              <div key={check.key} className="adm-status-row">
                {check.status === "up" ? (
                  <CheckCircle2 className="adm-status-icon is-up" aria-hidden />
                ) : (
                  <XCircle className="adm-status-icon is-down" aria-hidden />
                )}
                <div>
                  <strong>{check.label}</strong>
                  <p>{check.message}</p>
                </div>
                <span className={cx("adm-badge", check.status === "up" ? "is-good" : "is-bad")}>
                  {check.status === "up" ? "Operational" : "Down"}
                </span>
              </div>
            ))
          )}
        </Panel>
        <p className="adm-muted" style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
          <Activity size={14} aria-hidden /> Checks query each data source and the sign-in configuration live.
        </p>
      </div>
    </>
  );
}
