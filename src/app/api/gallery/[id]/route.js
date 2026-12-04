import { NextResponse } from "next/server";
import { deleteGalleryItem } from "@/lib/gallery-store";
import { requireAdminApi } from "@/lib/admin-auth";
import { logAdminEvent } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

export async function DELETE(request, { params }) {
  try {
    const { session, response } = await requireAdminApi();
    if (response) return response;

    const removed = await deleteGalleryItem((await params).id);
    await logAdminEvent({ actor: session.user.email, action: "gallery.deleted", target: removed.originalName || removed.id, headers: request.headers });
    return NextResponse.json({ item: removed });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to delete gallery image." },
      { status: 400 }
    );
  }
}
