import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/lib/admin-auth";
import { buildAnalyticsReport, parseRange } from "@/lib/analytics-store";
import { listContactMessages } from "@/lib/contact-store";
import { listNewsletterSubscribers } from "@/lib/newsletter-store";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const unauthorized = await requireAdminApiSession();
    if (unauthorized) {
      return unauthorized;
    }

    const range = parseRange(new URL(request.url).searchParams.get("range"));
    const [contacts, subscribers] = await Promise.all([
      listContactMessages(),
      listNewsletterSubscribers()
    ]);
    const report = await buildAnalyticsReport({ range, contacts, subscribers });
    return NextResponse.json(report);
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to load analytics." },
      { status: 500 }
    );
  }
}
