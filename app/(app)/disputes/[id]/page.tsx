import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarDays, CheckCircle2, MessageSquareWarning } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/ui/status-badge";
import { createClient, getProfile } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DisputeDetailPage({ params }: { params: { id: string } }) {
  const profile = (await getProfile()) as Profile | null;
  if (!profile) redirect("/signin");

  const supabase = createClient() as unknown as SupabaseClient;
  const { data: dispute } = await supabase
    .from("disputes")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();
  if (!dispute) notFound();

  const { data: listing } = dispute.listing_id
    ? await supabase.from("listings").select("id,title").eq("id", dispute.listing_id).maybeSingle()
    : { data: null };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/disputes"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft />
        Back to disputes
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{dispute.subject}</h1>
          <p className="text-sm text-muted-foreground">
            {listing?.title ? `About ${listing.title} · ` : ""}
            Opened {formatDateTime(dispute.created_at)}
          </p>
        </div>
        <StatusBadge status={dispute.status} />
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquareWarning className="size-4" />
            Your report
          </CardTitle>
          <CardDescription>What you told us when you raised this issue</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{dispute.description}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="size-4" />
            Admin response
          </CardTitle>
          <CardDescription>
            {dispute.resolved_at ? `Updated ${formatDateTime(dispute.resolved_at)}` : "Pending review"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {dispute.resolution ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{dispute.resolution}</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              An admin hasn't responded yet. We'll show the outcome here as soon as it is ready.
            </p>
          )}
          <Separator className="my-5" />
          <div className="flex flex-wrap gap-x-8 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" />
              Last updated {formatDateTime(dispute.updated_at)}
            </span>
            <span>Case ID: {dispute.id.slice(0, 8)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
