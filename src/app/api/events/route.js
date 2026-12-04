import { NextResponse } from "next/server";
import { createEvent, listEvents } from "@/lib/events-store";
import { requireAdminApi } from "@/lib/admin-auth";
import { logAdminEvent } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await listEvents();
    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to load events." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const { session, response } = await requireAdminApi();
    if (response) return response;

    const payload = await request.json();
    const created = await createEvent(payload);
    await logAdminEvent({ actor: session.user.email, action: "events.created", target: created.title, headers: request.headers });
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to create event." },
      { status: 400 }
    );
  }
}
