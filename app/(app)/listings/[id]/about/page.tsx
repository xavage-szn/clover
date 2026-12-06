import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, ShieldCheck } from "lucide-react";
import { SubpageShell } from "@/components/listings/subpage-shell";
import { BotBadge } from "@/components/offers/bot-watcher";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { loadListing } from "@/lib/listing-data";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "About this opportunity" };

export default async function AboutPage({ params }: { params: { id: string } }) {
  const listing = await loadListing(params.id);
  if (!listing) notFound();
  const place = [listing.profiles?.city, listing.profiles?.state].filter(Boolean).join(", ");

  return (
    <SubpageShell listingId={listing.id} projectTitle={listing.title} title="About" description={listing.category}>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">The opportunity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{listing.description}</p>
          {listing.target_date ? (
            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5" />
              Target {formatDate(listing.target_date)}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">The farmer</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-3">
          <Avatar name={listing.profiles?.full_name} src={listing.profiles?.avatar_url} className="size-12" />
          <div className="min-w-0">
            <p className="font-medium">
              {listing.profiles?.full_name ?? "Clover farmer"}
              {listing.profiles?.is_bot ? <BotBadge /> : null}
            </p>
            <p className="text-xs text-muted-foreground">
              {place || "Nigeria"} · On Clover since {formatDate(listing.created_at)}
            </p>
          </div>
          {listing.profiles ? (
            <Badge variant="success" className="ml-auto gap-1">
              <ShieldCheck className="size-3" />
              Verified profile
            </Badge>
          ) : null}
        </CardContent>
      </Card>
    </SubpageShell>
  );
}
