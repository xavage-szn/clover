import { notFound } from "next/navigation";
import { getProfile } from "@/lib/supabase/server";

/**
 * Defence in depth for admin pages. The middleware already keeps every non-admin out of /admin, and
 * this makes each page refuse to load its data for them too. It answers "not found" instead of
 * throwing, so a visitor on the admin sign-in never triggers a server error.
 */
export async function requireAdminPage() {
  const profile = await getProfile().catch(() => null);
  if (!profile || profile.role !== "admin") notFound();
  return profile;
}
