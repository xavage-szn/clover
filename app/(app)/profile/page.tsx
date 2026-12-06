import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { MobileProfile } from "@/components/mobile/mobile-profile";
import { getProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profile | Clover",
  description: "Review your Clover account details, security, KYC and preferences.",
};

export default async function ProfilePage() {
  const profile = await getProfile().catch(() => null);
  if (!profile) redirect("/signin");

  return <MobileProfile profile={profile} />;
}
