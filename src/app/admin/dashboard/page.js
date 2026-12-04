import AdminApp from "@/components/admin/AdminApp";
import { requireAdminPageSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const session = await requireAdminPageSession();

  return (
    <AdminApp
      userEmail={session?.user?.email || ""}
      userRole={session?.user?.role || "admin"}
      localBypass={Boolean(session?.localBypass)}
    />
  );
}
