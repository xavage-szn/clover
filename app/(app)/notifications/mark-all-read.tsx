"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function MarkAllRead({ userId }: { userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  async function markAll() {
    setBusy(true);
    await createClient().from("notifications").update({ read: true } as never).eq("user_id", userId).eq("read", false);
    setBusy(false);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={() => void markAll()}
      disabled={busy}
      className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 transition-opacity hover:underline disabled:opacity-50"
    >
      <CheckCheck className="size-4" />
      {busy ? "Marking…" : "Mark all as read"}
    </button>
  );
}
