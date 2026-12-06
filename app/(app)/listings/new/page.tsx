import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadPlatformSettings } from "@/lib/settings";
import { createClient, getProfile } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { NewListingForm } from "./new-listing-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create an opportunity",
};

export default async function NewListingPage() {
  const profile = (await getProfile()) as Profile | null;
  if (!profile) redirect("/signin?next=/listings/new");
  if (profile.role !== "farmer") redirect("/dashboard");
  const settings = await loadPlatformSettings(createClient());

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          For farmers
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          List a new opportunity
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Tell investors what you are growing, how much you need, and how you will share the
          upside. Clover reviews every listing before it goes live.
        </p>
      </div>
      <div className="mt-8">
        <NewListingForm userId={profile.id} limits={settings} />
      </div>
    </div>
  );
}
