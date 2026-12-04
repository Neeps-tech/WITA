import { AlertTriangle, CheckCircle2 } from "lucide-react";

// Shared frame for the sign-in, forgot-password and reset-password pages.
export function AuthCard({ title, subtitle, children, footer }) {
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
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
        {children}
        {footer ? <div className="adm-login-foot">{footer}</div> : null}
      </div>
    </main>
  );
}

export function AuthMessage({ tone = "error", children }) {
  if (!children) return null;
  const success = tone === "success";
  return (
    <div
      className={success ? "adm-alert is-success" : tone === "info" ? "adm-alert is-info" : "adm-alert"}
      role={success || tone === "info" ? "status" : "alert"}
    >
      {success ? <CheckCircle2 aria-hidden /> : <AlertTriangle aria-hidden />}
      <div>{children}</div>
    </div>
  );
}
