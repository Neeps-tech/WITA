"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import {
  Activity,
  CalendarDays,
  CircleUser,
  ExternalLink,
  Images,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Newspaper,
  ScrollText,
  ShieldCheck,
  Users
} from "lucide-react";
import { Toasts, cx } from "@/components/admin/ui";
import {
  EventsSection,
  GallerySection,
  MessagesSection,
  NewsSection,
  OverviewSection,
  SubscribersSection,
  SystemSection,
  api
} from "@/components/admin/sections";
import { AccountSection, ActivitySection, TeamSection } from "@/components/admin/security-sections";

const NAV = [
  { group: null, items: [{ key: "overview", label: "Overview", icon: LayoutDashboard }] },
  {
    group: "Audience",
    items: [
      { key: "messages", label: "Messages", icon: Inbox },
      { key: "subscribers", label: "Subscribers", icon: Users }
    ]
  },
  {
    group: "Content",
    items: [
      { key: "news", label: "News", icon: Newspaper },
      { key: "events", label: "Events", icon: CalendarDays },
      { key: "gallery", label: "Gallery", icon: Images }
    ]
  },
  {
    group: "Settings",
    items: [
      { key: "account", label: "Account", icon: CircleUser },
      { key: "team", label: "Team", icon: ShieldCheck },
      { key: "activity", label: "Activity log", icon: ScrollText },
      { key: "system", label: "System status", icon: Activity }
    ]
  }
];

const SECTIONS = {
  overview: OverviewSection,
  messages: MessagesSection,
  subscribers: SubscribersSection,
  news: NewsSection,
  events: EventsSection,
  gallery: GallerySection,
  system: SystemSection,
  account: AccountSection,
  team: TeamSection,
  activity: ActivitySection
};

function sectionFromHash() {
  if (typeof window === "undefined") return "overview";
  const key = window.location.hash.replace("#", "");
  return SECTIONS[key] ? key : "overview";
}

export default function AdminApp({ userEmail, userRole = "admin", localBypass = false }) {
  const [section, setSection] = useState("overview");
  const [navOpen, setNavOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [newMessages, setNewMessages] = useState(0);

  useEffect(() => {
    setSection(sectionFromHash());
    const onHash = () => setSection(sectionFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    api("/api/contact-messages")
      .then(({ items = [] }) => {
        const weekAgo = Date.now() - 7 * 86400000;
        setNewMessages(items.filter((m) => new Date(m.createdAt).getTime() >= weekAgo).length);
      })
      .catch(() => {});
  }, []);

  const goTo = useCallback((key) => {
    window.location.hash = key;
    setSection(key);
    setNavOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  const notify = useCallback((tone, message) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((current) => [...current.slice(-3), { id, tone, message }]);
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), tone === "error" ? 7000 : 4000);
  }, []);

  const Topbar = useMemo(
    () =>
      function TopbarInner({ title, description, actions }) {
        return (
          <header className="adm-topbar">
            <button
              type="button"
              className="adm-icon-btn adm-menu-btn"
              aria-label="Open menu"
              onClick={() => setNavOpen(true)}
            >
              <Menu aria-hidden />
            </button>
            <div>
              <h1>{title}</h1>
              {description ? <p>{description}</p> : null}
            </div>
            {actions ? <div className="adm-topbar-actions">{actions}</div> : null}
          </header>
        );
      },
    []
  );

  const Section = SECTIONS[section];
  const user = useMemo(() => ({ email: userEmail, role: userRole, localBypass }), [userEmail, userRole, localBypass]);
  const initial = (userEmail || "A").charAt(0).toUpperCase();

  return (
    <div className={cx("adm-shell", navOpen && "is-nav-open")}>
      {navOpen ? <div className="adm-nav-scrim" onClick={() => setNavOpen(false)} aria-hidden /> : null}

      <aside className="adm-sidebar" aria-label="Admin navigation">
        <div className="adm-brand">
          <img src="/images/wita-logo.png" alt="" />
          <div>
            <strong>WITA Admin</strong>
            <span>Women In Tourism Africa</span>
          </div>
        </div>

        <nav>
          {NAV.map((group) => (
            <div key={group.group || "main"}>
              {group.group ? <div className="adm-nav-label">{group.group}</div> : null}
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={cx("adm-nav-item", section === item.key && "is-active")}
                    aria-current={section === item.key ? "page" : undefined}
                    onClick={() => goTo(item.key)}
                  >
                    <Icon aria-hidden />
                    {item.label}
                    {item.key === "messages" && newMessages > 0 ? (
                      <span className="adm-nav-badge" title={`${newMessages} in the last 7 days`}>
                        {newMessages}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="adm-sidebar-foot">
          <a className="adm-nav-item" href="/" target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden />
            View website
          </a>
          <button type="button" className="adm-user" onClick={() => goTo("account")} title="Account settings">
            <span className="adm-avatar" aria-hidden>
              {initial}
            </span>
            <span style={{ minWidth: 0, textAlign: "left" }}>
              <span className="adm-user-email" title={userEmail}>
                {localBypass ? "Local dev (no sign-in)" : userEmail}
              </span>
              <span className="adm-user-role">{userRole === "owner" ? "Owner" : "Admin"}</span>
            </span>
          </button>
          {!localBypass ? (
            <button type="button" className="adm-nav-item" onClick={() => signOut({ callbackUrl: "/admin/login" })}>
              <LogOut aria-hidden />
              Sign out
            </button>
          ) : null}
        </div>
      </aside>

      <main className="adm-main">
        <Section Topbar={Topbar} notify={notify} goTo={goTo} user={user} />
      </main>

      <Toasts toasts={toasts} onDismiss={(id) => setToasts((current) => current.filter((t) => t.id !== id))} />
    </div>
  );
}
