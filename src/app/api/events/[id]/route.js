import { NextResponse } from "next/server";
import { deleteEvent, updateEvent } from "@/lib/events-store";
import { requireAdminApi } from "@/lib/admin-auth";
import { logAdminEvent } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

export async function PUT(request, { params }) {
  try {
    const { session, response } = await requireAdminApi();
    if (response) return response;

    const payload = await request.json();
    const updated = await updateEvent((await params).id, payload);
    await logAdminEvent({ actor: session.user.email, action: "events.updated", target: updated.title, headers: request.headers });
    return NextResponse.json({ item: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to update event." },
      { status: 400 }
    );
  }
}

export async function DELETE(request, { params }) {
  try {
    const { session, response } = await requireAdminApi();
    if (response) return response;

    const deleted = await deleteEvent((await params).id);
    await logAdminEvent({ actor: session.user.email, action: "events.deleted", target: deleted.id, headers: request.headers });
    return NextResponse.json({ item: deleted });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to delete event." },
      { status: 400 }
    );
  }
}
