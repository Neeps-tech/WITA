import AdminApp from "@/components/admin/AdminApp";
import { requireAdminPageSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const session = await requireAdminPageSession();

  return <AdminApp userEmail={session?.user?.email || ""} localBypass={Boolean(session?.localBypass)} />;
}
