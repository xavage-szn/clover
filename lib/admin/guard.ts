import { getProfile } from "@/lib/supabase/server";

/**
 * Defence in depth for admin pages. The admin layout already shows the sign-in to anyone who is
 * not an admin, and this makes each page refuse to load its data for them too.
 */
export async function requireAdminPage() {
  const profile = await getProfile().catch(() => null);
  if (!profile || profile.role !== "admin") throw new Error("Admin access required.");
  return profile;
}
