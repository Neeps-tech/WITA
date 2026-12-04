import { redirect } from "next/navigation";
import AdminLoginPanel from "@/components/wita/AdminLoginPanel";
import { isGoogleLoginConfigured, isPasswordLoginConfigured } from "@/lib/auth-options";
import { getAdminSession, isLocalDevAdminBypassEnabled } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({ searchParams }) {
  const query = await searchParams;
  const bypassEnabled = isLocalDevAdminBypassEnabled();
  const session = await getAdminSession();

  if (bypassEnabled || session) {
    redirect("/admin/dashboard");
  }

  return (
    <AdminLoginPanel
      error={typeof query?.error === "string" ? query.error : ""}
      notice={typeof query?.notice === "string" ? query.notice : ""}
      passwordReady={isPasswordLoginConfigured()}
      googleReady={isGoogleLoginConfigured()}
      bypassEnabled={bypassEnabled}
    />
  );
}
