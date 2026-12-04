import { NextResponse } from "next/server";
import { createNews, listNews } from "@/lib/news-store";
import { requireAdminApi } from "@/lib/admin-auth";
import { logAdminEvent } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await listNews();
    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to load news." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const { session, response } = await requireAdminApi();
    if (response) return response;

    const payload = await request.json();
    const created = await createNews(payload);
    await logAdminEvent({ actor: session.user.email, action: "news.created", target: created.title, headers: request.headers });
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to create news item." },
      { status: 400 }
    );
  }
}
