import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProfile, getSessionUser } from "@/lib/supabase/server";
import { OnboardingForm } from "./onboarding-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Complete your profile | Clover",
  description: "Choose how you'll use Clover and verify your identity.",
};

export default async function OnboardingPage() {
  const [user, profile] = await Promise.all([getSessionUser(), getProfile()]);

  if (!user) redirect("/signin");

  const metadata = user.user_metadata as Record<string, unknown> | undefined;
  const rawName = metadata?.full_name ?? metadata?.name;
  const fullName = profile?.full_name ?? (typeof rawName === "string" ? rawName : "");

  return (
    <OnboardingForm
      fullName={fullName}
      email={user.email ?? ""}
      hasProfile={Boolean(profile)}
    />
  );
}
