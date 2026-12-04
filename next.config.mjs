/** @type {import('next').NextConfig} */

const securityHeaders = [
  // Don't let other sites embed this one in a frame (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  // Browsers must not guess content types.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Only send the origin to other sites, never full URLs (which can contain tokens).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The site doesn't use these device features.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // Always use HTTPS once a browser has seen the site over HTTPS (ignored on http://localhost).
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }
];

const privateHeaders = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Cache-Control", value: "no-store, max-age=0" }
];

const nextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"]
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin/:path*", headers: privateHeaders },
      { source: "/admin", headers: privateHeaders },
      { source: "/api/:path*", headers: privateHeaders }
    ];
  }
};

export default nextConfig;
