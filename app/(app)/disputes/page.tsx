import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, MessageSquareWarning, Plus } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { createClient, getProfile } from "@/lib/supabase/server";
import { formatDate, truncate } from "@/lib/utils";
import type { Dispute, Listing, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DisputesPage() {
  const profile = (await getProfile()) as Profile | null;
  if (!profile) redirect("/signin");

  const supabase = createClient() as unknown as SupabaseClient;
  const { data: disputes } = await supabase
    .from("disputes")
    .select("*")
    .eq("raised_by", profile.id)
    .order("created_at", { ascending: false });

  const listingIds = Array.from(
    new Set((disputes ?? []).map((dispute) => dispute.listing_id).filter(Boolean) as string[])
  );
  const { data: listings } = listingIds.length
    ? await supabase.from("listings").select("id,title").in("id", listingIds)
    : { data: [] as Pick<Listing, "id" | "title">[] };
  const titleById = new Map((listings ?? []).map((listing) => [listing.id, listing.title]));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Disputes</h1>
          <p className="text-sm text-muted-foreground">
            Raise an issue about an investment or payment and track how it is handled.
          </p>
        </div>
        <Button asChild>
          <Link href="/disputes/new">
            <Plus />
            New dispute
          </Link>
        </Button>
      </header>

      {(disputes ?? []).length ? (
        <div className="space-y-3">
          {(disputes as Dispute[]).map((dispute) => (
            <Link
              key={dispute.id}
              href={`/disputes/${dispute.id}`}
              className="group block rounded-lg border bg-card p-5 transition-colors hover:border-foreground/30 hover:bg-muted/30"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {dispute.listing_id ? titleById.get(dispute.listing_id) ?? "Opportunity" : "General issue"}
                  </p>
                  <h2 className="mt-1.5 text-base font-semibold">{dispute.subject}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={dispute.status} />
                  <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </div>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{truncate(dispute.description, 180)}</p>
              <p className="mt-4 text-xs text-muted-foreground">Opened {formatDate(dispute.created_at)}</p>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={MessageSquareWarning}
          title="No disputes yet"
          description="If something about an investment, payout or listing doesn't look right, raise it here."
          action={
            <Button asChild size="sm">
              <Link href="/disputes/new">Raise a dispute</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
