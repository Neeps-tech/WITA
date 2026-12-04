import crypto from "crypto";
import { getBackendName, insertRow, listRowsSince } from "@/lib/db";

// Cookieless, first-party page-view analytics.
// A visitor is identified only by a one-way hash of (daily salt + IP + user agent),
// so the same person counts once per day and nothing personal is stored.

const BOT_PATTERN =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|headless|lighthouse|pagespeed|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch|go-http|java\//i;

const RANGES = { "7d": 7, "30d": 30, "90d": 90 };

function cleanPath(value) {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  const path = value.split("?")[0].split("#")[0].slice(0, 300);
  if (path.startsWith("/admin") || path.startsWith("/api") || path.startsWith("/_next")) return null;
  return path.length > 1 ? path.replace(/\/+$/, "") : "/";
}

function referrerHost(referrer, ownHost) {
  if (typeof referrer !== "string" || !referrer) return "";
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "").toLowerCase();
    if (!host || host === ownHost) return "";
    return host.slice(0, 120);
  } catch {
    return "";
  }
}

function deviceFrom(ua) {
  if (/ipad|tablet|kindle|playbook|silk|(android(?!.*mobile))/i.test(ua)) return "Tablet";
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return "Mobile";
  return "Desktop";
}

function browserFrom(ua) {
  if (/edg\//i.test(ua)) return "Edge";
  if (/opr\/|opera/i.test(ua)) return "Opera";
  if (/samsungbrowser/i.test(ua)) return "Samsung Internet";
  if (/firefox|fxios/i.test(ua)) return "Firefox";
  if (/chrome|crios/i.test(ua)) return "Chrome";
  if (/safari/i.test(ua)) return "Safari";
  return "Other";
}

function countryFrom(headers) {
  const direct = headers.get("x-country") || headers.get("x-vercel-ip-country") || headers.get("cf-ipcountry");
  if (direct && /^[A-Za-z]{2}$/.test(direct)) return direct.toUpperCase();

  const geo = headers.get("x-nf-geo");
  if (geo) {
    try {
      const decoded = JSON.parse(Buffer.from(geo, "base64").toString("utf-8"));
      const code = decoded?.country?.code;
      if (code && /^[A-Za-z]{2}$/.test(code)) return code.toUpperCase();
    } catch {
      // ignore malformed geo header
    }
  }
  return "";
}

function clientIp(headers) {
  return (
    headers.get("x-nf-client-connection-ip") ||
    headers.get("x-real-ip") ||
    (headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "unknown"
  );
}

function visitorHash(ip, ua, day) {
  const salt = process.env.NEXTAUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "wita";
  return crypto.createHash("sha256").update(`${salt}|${day}|${ip}|${ua}`).digest("hex").slice(0, 32);
}

/** Records one page view. Returns false when the hit is ignored (bot, admin page, bad input). */
export async function recordPageView({ path, referrer, headers }) {
  const ua = (headers.get("user-agent") || "").slice(0, 400);
  if (!ua || BOT_PATTERN.test(ua)) return false;

  const cleanedPath = cleanPath(path);
  if (!cleanedPath) return false;

  // Don't try to write to JSON files on a read-only production filesystem.
  if (getBackendName() === "json" && process.env.NODE_ENV === "production") return false;

  const ownHost = (headers.get("host") || "").replace(/^www\./, "").split(":")[0].toLowerCase();

  // Local development shares the production database, so don't let it skew the stats.
  const isLocalHost = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(ownHost) || ownHost.endsWith(".local");
  if (isLocalHost && process.env.WITA_TRACK_LOCALHOST !== "1") return false;

  const now = new Date();

  await insertRow("pageViews", {
    ...(getBackendName() === "json" ? { id: crypto.randomUUID() } : {}),
    path: cleanedPath,
    referrerHost: referrerHost(referrer, ownHost),
    country: countryFrom(headers),
    device: deviceFrom(ua),
    browser: browserFrom(ua),
    visitorHash: visitorHash(clientIp(headers), ua, now.toISOString().slice(0, 10)),
    createdAt: now.toISOString()
  });
  return true;
}

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

function topCounts(rows, key, { limit = 8, emptyLabel = null } = {}) {
  const counts = new Map();
  for (const row of rows) {
    const value = row[key] || emptyLabel;
    if (!value) continue;
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

function uniqueCount(rows) {
  return new Set(rows.map((row) => `${row.visitorHash}|${dayKey(new Date(row.createdAt))}`)).size;
}

function change(current, previous) {
  if (!previous) return current ? null : 0;
  return Math.round(((current - previous) / previous) * 100);
}

export function parseRange(value) {
  return RANGES[value] ? value : "30d";
}

/**
 * Builds the analytics report for the last N days, compared with the N days before.
 * `contacts` and `subscribers` are full lists (they're small) used for conversions.
 */
export async function buildAnalyticsReport({ range, contacts = [], subscribers = [] }) {
  const days = RANGES[parseRange(range)];
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const currentStart = new Date(todayStart.getTime() - (days - 1) * 86400000);
  const previousStart = new Date(currentStart.getTime() - days * 86400000);

  const rows = await listRowsSince("pageViews", previousStart.toISOString(), [
    "path",
    "referrerHost",
    "country",
    "device",
    "browser",
    "visitorHash",
    "createdAt"
  ]);

  const current = rows.filter((row) => new Date(row.createdAt) >= currentStart);
  const previous = rows.filter((row) => new Date(row.createdAt) < currentStart);

  const inWindow = (items, start, end) =>
    items.filter((item) => {
      const time = new Date(item.createdAt).getTime();
      return time >= start.getTime() && (!end || time < end.getTime());
    }).length;

  const messagesNow = inWindow(contacts, currentStart);
  const messagesBefore = inWindow(contacts, previousStart, currentStart);
  const signupsNow = inWindow(subscribers, currentStart);
  const signupsBefore = inWindow(subscribers, previousStart, currentStart);

  const visitorsNow = uniqueCount(current);
  const visitorsBefore = uniqueCount(previous);
  const conversionsNow = messagesNow + signupsNow;
  const conversionsBefore = messagesBefore + signupsBefore;
  const rate = (conversions, visitors) => (visitors ? (conversions / visitors) * 100 : 0);

  // Daily series, zero-filled.
  const series = [];
  const byDay = new Map();
  for (let i = 0; i < days; i += 1) {
    const date = new Date(currentStart.getTime() + i * 86400000);
    const entry = { date: dayKey(date), pageviews: 0, visitors: new Set() };
    byDay.set(entry.date, entry);
    series.push(entry);
  }
  for (const row of current) {
    const entry = byDay.get(dayKey(new Date(row.createdAt)));
    if (entry) {
      entry.pageviews += 1;
      entry.visitors.add(row.visitorHash);
    }
  }

  const pageviewsNow = current.length;
  const pageviewsBefore = previous.length;

  return {
    range: parseRange(range),
    days,
    since: currentStart.toISOString(),
    backend: getBackendName(),
    totals: {
      visitors: { value: visitorsNow, change: change(visitorsNow, visitorsBefore) },
      pageviews: { value: pageviewsNow, change: change(pageviewsNow, pageviewsBefore) },
      viewsPerVisitor: {
        value: visitorsNow ? Math.round((pageviewsNow / visitorsNow) * 10) / 10 : 0,
        change: change(
          visitorsNow ? pageviewsNow / visitorsNow : 0,
          visitorsBefore ? pageviewsBefore / visitorsBefore : 0
        )
      },
      messages: { value: messagesNow, change: change(messagesNow, messagesBefore) },
      signups: { value: signupsNow, change: change(signupsNow, signupsBefore) },
      conversionRate: {
        value: Math.round(rate(conversionsNow, visitorsNow) * 10) / 10,
        change: change(rate(conversionsNow, visitorsNow), rate(conversionsBefore, visitorsBefore))
      }
    },
    series: series.map((entry) => ({
      date: entry.date,
      pageviews: entry.pageviews,
      visitors: entry.visitors.size
    })),
    topPages: topCounts(current, "path", { limit: 8 }),
    referrers: topCounts(current, "referrerHost", { limit: 8, emptyLabel: "Direct / none" }),
    countries: topCounts(current, "country", { limit: 8, emptyLabel: "Unknown" }),
    devices: topCounts(current, "device", { limit: 3 }),
    browsers: topCounts(current, "browser", { limit: 5 }),
    generatedAt: new Date().toISOString()
  };
}
