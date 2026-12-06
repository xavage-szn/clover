"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import type { PlatformActionResult } from "@/app/(app)/admin/platform-actions";

/** A button that opens a confirmation dialog, with a reason box, then runs an admin action. */
export function ConfirmAction({
  label,
  title,
  description,
  reasonLabel = "Reason",
  requireReason = false,
  submit,
  variant = "outline",
  icon: Icon,
}: {
  label: string;
  title: string;
  description: string;
  reasonLabel?: string;
  requireReason?: boolean;
  submit: (reason: string) => Promise<PlatformActionResult>;
  variant?: "default" | "outline" | "destructive";
  icon: LucideIcon;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function confirm() {
    if (requireReason && reason.trim().length < 5) {
      setError("Add a short reason first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await submit(reason);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast({ title: "Done", description: result.message, variant: "success" });
      setOpen(false);
      setReason("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="sm" variant={variant} className={variant === "outline" ? "bg-white" : ""} onClick={() => setOpen(true)}>
        <Icon />
        {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setError("");
            setReason("");
          }
        }}
        title={title}
        description={description}
      >
        <div className="space-y-4">
          <FormField label={reasonLabel} htmlFor="confirm-reason" error={error} required={requireReason}>
            <Textarea
              id="confirm-reason"
              rows={3}
              value={reason}
              maxLength={300}
              onChange={(event) => setReason(event.target.value)}
              placeholder={requireReason ? "Explain why" : "Optional note"}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button size="sm" variant={variant === "outline" ? "default" : variant} onClick={confirm} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Icon />}
              {busy ? "Working…" : label}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
