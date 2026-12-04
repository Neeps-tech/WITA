"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Inbox, X } from "lucide-react";

export function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

export function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(value || 0);
}

export function formatDateTime(value) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(parsed);
}

export function formatRelative(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  const seconds = Math.round((Date.now() - parsed.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDateTime(value).split(",").slice(0, 2).join(",");
}

export function Button({ variant, size, className, children, ...props }) {
  return (
    <button
      type="button"
      className={cx(
        "adm-btn",
        variant === "primary" && "is-primary",
        variant === "danger" && "is-danger",
        variant === "quiet" && "is-quiet",
        size === "sm" && "is-sm",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function IconButton({ label, danger, children, ...props }) {
  return (
    <button
      type="button"
      className={cx("adm-icon-btn", danger && "is-danger")}
      aria-label={label}
      title={label}
      {...props}
    >
      {children}
    </button>
  );
}

export function Panel({ title, description, actions, children, className, bodyClassName, flush }) {
  return (
    <section className={cx("adm-panel", className)}>
      {title ? (
        <header className="adm-panel-head">
          <div>
            <h2>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          {actions ? <div className="adm-panel-actions">{actions}</div> : null}
        </header>
      ) : null}
      {flush ? children : <div className={cx("adm-panel-body", bodyClassName)}>{children}</div>}
    </section>
  );
}

export function Delta({ value, inverse = false }) {
  if (value === null || value === undefined) {
    return <span className="adm-delta">New</span>;
  }
  if (value === 0) {
    return <span className="adm-delta">0%</span>;
  }
  const good = inverse ? value < 0 : value > 0;
  return (
    <span className={cx("adm-delta", good ? "is-up" : "is-down")}>
      {value > 0 ? <ArrowUpRight aria-hidden /> : <ArrowDownRight aria-hidden />}
      {Math.abs(value)}%
    </span>
  );
}

export function StatTile({ icon: Icon, label, value, change, suffix, foot }) {
  return (
    <div className="adm-panel adm-stat">
      <span className="adm-stat-label">
        {Icon ? <Icon aria-hidden /> : null}
        {label}
      </span>
      <span className="adm-stat-value">
        {value}
        {suffix}
      </span>
      <span className="adm-stat-foot">
        {change !== undefined ? <Delta value={change} /> : null}
        {foot}
      </span>
    </div>
  );
}

export function BarList({ items, labelHeader, valueHeader = "Views", empty = "No data yet", format }) {
  if (!items?.length) {
    return <p className="adm-muted">{empty}</p>;
  }
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div>
      <div className="adm-barlist-head">
        <span>{labelHeader}</span>
        <span>{valueHeader}</span>
      </div>
      <ul className="adm-barlist">
        {items.map((item) => (
          <li key={item.label} title={`${item.label}: ${formatNumber(item.value)}`}>
            <span className="adm-barlist-fill" style={{ width: `${(item.value / max) * 100}%` }} />
            <span className="adm-barlist-label">{format ? format(item.label) : item.label}</span>
            <span className="adm-barlist-value">{formatNumber(item.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, children }) {
  return (
    <div className="adm-empty">
      <Icon aria-hidden />
      <strong>{title}</strong>
      {children ? <span>{children}</span> : null}
    </div>
  );
}

export function Skeleton({ height = 16, width = "100%", style }) {
  return <div className="adm-skeleton" style={{ height, width, ...style }} aria-hidden />;
}

export function Alert({ tone = "error", children }) {
  return (
    <div className={cx("adm-alert", tone === "info" && "is-info")} role={tone === "error" ? "alert" : "status"}>
      <AlertTriangle aria-hidden />
      <div>{children}</div>
    </div>
  );
}

function useEscape(onClose) {
  useEffect(() => {
    function handle(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [onClose]);
}

export function Drawer({ title, onClose, children, footer, onSubmit }) {
  useEscape(onClose);
  const firstField = useRef(null);
  useEffect(() => {
    firstField.current?.querySelector("input, textarea, select")?.focus();
  }, []);

  return (
    <div className="adm-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form
        className="adm-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit?.();
        }}
      >
        <header className="adm-drawer-head">
          <h2>{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X aria-hidden />
          </IconButton>
        </header>
        <div className="adm-drawer-body" ref={firstField}>
          {children}
        </div>
        {footer ? <footer className="adm-drawer-foot">{footer}</footer> : null}
      </form>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = "Delete", busy, onConfirm, onCancel }) {
  useEscape(onCancel);
  return (
    <div className="adm-overlay" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <div className="adm-dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="adm-dialog-actions">
          <Button onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy} autoFocus>
            {busy ? "Deleting..." : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function Field({ label, htmlFor, hint, children }) {
  return (
    <div className="adm-field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}

export function Toasts({ toasts, onDismiss }) {
  return (
    <div className="adm-toasts" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={cx("adm-toast", `is-${toast.tone}`)} role="status">
          {toast.tone === "error" ? <AlertTriangle aria-hidden /> : <CheckCircle2 aria-hidden />}
          <span style={{ flex: 1 }}>{toast.message}</span>
          <button
            type="button"
            className="adm-icon-btn"
            style={{ width: 20, height: 20, color: "#98a2b3" }}
            aria-label="Dismiss"
            onClick={() => onDismiss(toast.id)}
          >
            <X aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
