import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import AdminLoginPanel from "@/components/wita/AdminLoginPanel";
import {
  authOptions,
  isAdminEmail,
  isGoogleLoginConfigured,
  isPasswordLoginConfigured
} from "@/lib/auth-options";
import { isLocalDevAdminBypassEnabled } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({ searchParams }) {
  const query = await searchParams;
  const bypassEnabled = isLocalDevAdminBypassEnabled();
  const session = await getServerSession(authOptions);
  const email = session?.user?.email || "";

  if (bypassEnabled || (session && isAdminEmail(email))) {
    redirect("/admin/dashboard");
  }

  return (
    <AdminLoginPanel
      error={typeof query?.error === "string" ? query.error : ""}
      passwordReady={isPasswordLoginConfigured()}
      googleReady={isGoogleLoginConfigured()}
      bypassEnabled={bypassEnabled}
    />
  );
}
