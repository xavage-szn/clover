import { AdminLogin } from "@/components/admin/admin-login";
import { getProfile } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = (await getProfile()) as Profile | null;

  // Anyone can open /admin. Only an admin account gets past the sign-in, and only that account is let in.
  if (!profile || profile.role !== "admin") {
    return <AdminLogin signedInAs={profile ? profile.email : null} />;
  }

  return <>{children}</>;
}
