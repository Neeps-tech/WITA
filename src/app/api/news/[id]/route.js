import { NextResponse } from "next/server";
import { deleteNews, updateNews } from "@/lib/news-store";
import { requireAdminApiSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function PUT(request, { params }) {
  try {
    const unauthorized = await requireAdminApiSession();
    if (unauthorized) {
      return unauthorized;
    }

    const payload = await request.json();
    const updated = await updateNews((await params).id, payload);
    return NextResponse.json({ item: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to update news item." },
      { status: 400 }
    );
  }
}

export async function DELETE(_request, { params }) {
  try {
    const unauthorized = await requireAdminApiSession();
    if (unauthorized) {
      return unauthorized;
    }

    const deleted = await deleteNews((await params).id);
    return NextResponse.json({ item: deleted });
  } catch (error) {
    return NextResponse.json(
      { error: error.message || "Failed to delete news item." },
      { status: 400 }
    );
  }
}
