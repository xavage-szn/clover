"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { disputeSchema } from "@/lib/validations";

export function DisputeForm({
  listings,
  initialListingId = "",
}: {
  listings: { id: string; label: string }[];
  initialListingId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [subject, setSubject] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [listingId, setListingId] = React.useState(initialListingId);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [generalError, setGeneralError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setGeneralError("");

    const parsed = disputeSchema.safeParse({
      subject,
      description,
      listing_id: listingId || null,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient() as unknown as SupabaseClient;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setGeneralError("Your session has expired. Sign in again and retry.");
        return;
      }

      const { data, error } = await supabase
        .from("disputes")
        .insert({
          raised_by: user.id,
          subject: parsed.data.subject,
          description: parsed.data.description,
          listing_id: parsed.data.listing_id ?? null,
        })
        .select("id")
        .single();
      if (error || !data) {
        setGeneralError(error?.message ?? "We couldn't save your dispute. Please try again.");
        return;
      }

      toast({
        title: "Dispute submitted",
        description: "An admin will review it and update you here.",
        variant: "success",
      });
      router.push(`/disputes/${data.id}`);
      router.refresh();
    } catch (error) {
      setGeneralError(
        error instanceof Error ? error.message : "We couldn't submit your dispute. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tell us what happened</CardTitle>
        <CardDescription>
          The more detail you give, the faster an admin can help. Your dispute is private.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate className="space-y-5">
          {generalError ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {generalError}
            </p>
          ) : null}

          <FormField label="Subject" htmlFor="dispute-subject" required error={errors.subject}>
            <Input
              id="dispute-subject"
              maxLength={120}
              placeholder="e.g. Investment return not reflected in my wallet"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              aria-invalid={Boolean(errors.subject)}
            />
          </FormField>

          <FormField
            label="Related opportunity (optional)"
            htmlFor="dispute-listing"
            error={errors.listing_id}
            hint="Choose one if your issue is about a specific listing."
          >
            <Select
              id="dispute-listing"
              value={listingId}
              onChange={(event) => setListingId(event.target.value)}
              placeholder="General issue — no specific opportunity"
            >
              {listings.map((listing) => (
                <option key={listing.id} value={listing.id}>
                  {listing.label}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            label="Description"
            htmlFor="dispute-description"
            required
            error={errors.description}
            hint="Include dates, amounts and anything else that will help us investigate."
          >
            <Textarea
              id="dispute-description"
              rows={7}
              maxLength={2000}
              placeholder="Describe the issue in detail…"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              aria-invalid={Boolean(errors.description)}
            />
          </FormField>

          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />}
            {busy ? "Submitting…" : "Submit dispute"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
