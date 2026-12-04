import { NextResponse } from "next/server";
import { recordPageView } from "@/lib/analytics-store";

export const dynamic = "force-dynamic";

// Public, cookieless page-view beacon. Always answers 204 so tracking can never
// break the site or leak whether a hit was stored.
export async function POST(request) {
  try {
    const text = await request.text();
    if (text.length <= 2000) {
      const payload = JSON.parse(text || "{}");
      await recordPageView({
        path: payload?.path,
        referrer: payload?.referrer,
        headers: request.headers
      });
    }
  } catch {
    // ignore: analytics must never surface errors to visitors
  }
  return new NextResponse(null, { status: 204 });
}
