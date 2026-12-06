import { requireAdminPage } from "@/lib/admin/guard";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Activity } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LiveEvents } from "@/components/admin/live-events";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PlatformEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;
  const { data } = await admin.from("platform_events").select("*").order("id", { ascending: false }).limit(100);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="size-4" />
          Live events
        </CardTitle>
        <CardDescription>
          Everything that happens on Clover, as it happens: signups, listings, investments, votes, payouts, reviews,
          disputes and admin actions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LiveEvents initial={(data ?? []) as unknown as PlatformEvent[]} />
      </CardContent>
    </Card>
  );
}
