import type { Metadata } from "next";
import { BusinessOnboardingForm } from "./business-onboarding-form";

export const metadata: Metadata = {
  title: "Business onboarding | Clover",
  description: "Tell us about your business so investors can find and fund you.",
};

export default function BusinessOnboardingPage({
  searchParams,
}: {
  searchParams: { role?: string };
}) {
  return <BusinessOnboardingForm role={searchParams.role} />;
}
