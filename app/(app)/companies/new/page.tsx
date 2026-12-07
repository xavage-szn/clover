import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient, getProfile } from "@/lib/supabase/server";
import { RegisterCompanyForm } from "./register-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Register a company" };

export default async function NewCompanyPage() {
  const profile = await getProfile();
  if (!profile) redirect("/signin?next=/companies/new");
  if (profile.role !== "farmer") redirect("/trade");

  const supabase = createClient() as unknown as SupabaseClient;
  const { data: wallet } = await supabase.from("wallets").select("balance").eq("user_id", profile.id).maybeSingle();
  const balance = Number((wallet as { balance?: number } | null)?.balance ?? 0);

  return (
    <div className="mx-auto w-full max-w-xl">
      <Link href="/companies" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        My companies
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Register your company</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Pick a ticker and the opening price of one share, deposit the starting capital and split shares with partners if you have any. An admin then reviews the company, and it goes live on the market once approved.
      </p>
      <div className="mt-6">
        <RegisterCompanyForm defaultSector={profile.primary_crop ?? ""} balance={balance} />
      </div>
    </div>
  );
}
