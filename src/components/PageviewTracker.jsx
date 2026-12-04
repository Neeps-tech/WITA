"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Sends one cookieless beacon per page view (including client-side navigations).
export default function PageviewTracker() {
  const pathname = usePathname();
  const lastPath = useRef(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin") || pathname === lastPath.current) return;
    const isFirstView = lastPath.current === null;
    lastPath.current = pathname;

    const body = JSON.stringify({
      path: pathname,
      // Only the first view in a visit has an external referrer worth recording.
      referrer: isFirstView ? document.referrer : ""
    });

    try {
      const blob = new Blob([body], { type: "application/json" });
      if (!navigator.sendBeacon?.("/api/track", blob)) {
        fetch("/api/track", { method: "POST", body, keepalive: true }).catch(() => {});
      }
    } catch {
      // analytics must never break the page
    }
  }, [pathname]);

  return null;
}
