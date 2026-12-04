// Reads client IP / user agent / origin from either a Web Request (route handlers)
// or a plain headers object (next-auth's authorize `req`).

function getHeader(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") return headers.get(name) || "";
  const value = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export function requestInfo(headers) {
  const ip =
    getHeader(headers, "x-nf-client-connection-ip") ||
    getHeader(headers, "x-real-ip") ||
    getHeader(headers, "x-forwarded-for").split(",")[0].trim() ||
    "";
  return {
    ip: ip.slice(0, 64),
    userAgent: getHeader(headers, "user-agent").slice(0, 300)
  };
}

/** Public origin of the current request (works behind Netlify's proxy and on deploy previews). */
export function requestOrigin(request) {
  const headers = request.headers;
  const host = getHeader(headers, "x-forwarded-host") || getHeader(headers, "host");
  const proto = getHeader(headers, "x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  if (host) return `${proto.split(",")[0]}://${host.split(",")[0]}`;
  return new URL(request.url).origin;
}
