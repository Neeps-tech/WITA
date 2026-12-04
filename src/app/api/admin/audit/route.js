import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { listAdminEvents } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { response } = await requireAdminApi();
  if (response) return response;

  try {
    const params = new URL(request.url).searchParams;
    const action = params.get("action") || "";
    const items = await listAdminEvents({
      limit: params.get("limit") || 300,
      action: /^[a-z_.]{1,40}$/.test(action) ? action : undefined
    });
    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Failed to load activity." }, { status: 500 });
  }
}
