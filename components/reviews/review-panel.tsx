"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquareText, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { StarRating } from "@/components/reviews/star-rating";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";

export type ReviewRow = {
  id: string;
  reviewer_name: string;
  reviewer_role: string;
  phase: "during" | "after";
  rating: number;
  comment: string | null;
  created_at: string;
};

type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };

/**
 * Reviews for one project. Investors review while they are invested and again after the project
 * matures; the farmer can rate their own project's run too. Admins see every review and a risk score.
 */
export function ReviewPanel({
  listingId,
  canReview,
  phase,
  blockedReason,
  mine,
  reviews,
}: {
  listingId: string;
  canReview: boolean;
  phase: "during" | "after" | null;
  blockedReason: string | null;
  mine: { rating: number; comment: string | null } | null;
  reviews: ReviewRow[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [rating, setRating] = React.useState(mine?.rating ?? 0);
  const [comment, setComment] = React.useState(mine?.comment ?? "");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const investorRatings = reviews.filter((review) => review.reviewer_role === "investor").map((review) => review.rating);
  const average = investorRatings.length ? investorRatings.reduce((sum, value) => sum + value, 0) / investorRatings.length : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (rating < 1) {
      setError("Choose a star rating first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const supabase = createClient() as unknown as Rpc;
      const { error: rpcError } = await supabase.rpc("submit_review", {
        p_listing_id: listingId,
        p_rating: rating,
        p_comment: comment.trim() || null,
      });
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      toast({
        title: mine ? "Review updated" : "Review sent",
        description: "Thanks. Admins use reviews to keep Clover safe.",
        variant: "success",
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="bg-white/85 backdrop-blur-sm">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Star className="size-4" />
          Reviews
          {average !== null ? (
            <span className="ml-1 inline-flex items-center gap-1.5 text-sm font-normal text-muted-foreground">
              <StarRating value={Math.round(average)} size="sm" />
              {average.toFixed(1)} ({investorRatings.length})
            </span>
          ) : null}
        </CardTitle>
        <CardDescription>
          Investors can review a project while they are invested and again once it matures. The farmer can rate how
          their project is running too.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {canReview ? (
          <form onSubmit={submit} className="space-y-3 rounded-lg border bg-secondary/30 p-4" noValidate>
            <p className="text-sm font-medium">
              {mine ? "Your review" : "Leave a review"}{" "}
              <span className="font-normal text-muted-foreground">
                ({phase === "after" ? "after maturity" : "while the project runs"})
              </span>
            </p>
            <StarRating value={rating} onChange={setRating} />
            <Textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="What is going well, or what worries you?"
              maxLength={1000}
              rows={3}
              aria-label="Review comment"
            />
            {error ? <p className="text-sm font-medium text-destructive" role="alert">{error}</p> : null}
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <MessageSquareText />}
              {busy ? "Sending…" : mine ? "Update review" : "Send review"}
            </Button>
          </form>
        ) : blockedReason ? (
          <p className="rounded-md border bg-secondary/30 px-4 py-3 text-sm text-muted-foreground">{blockedReason}</p>
        ) : null}

        {reviews.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reviews yet.</p>
        ) : (
          <ul className="divide-y divide-black/10">
            {reviews.map((review) => (
              <li key={review.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StarRating value={review.rating} size="sm" />
                  <span className="text-sm font-medium">{review.reviewer_name}</span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] capitalize text-muted-foreground">
                    {review.reviewer_role}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {review.phase === "after" ? "after maturity" : "while invested"} · {formatDateTime(review.created_at)}
                  </span>
                </div>
                {review.comment ? <p className="mt-1 text-sm">{review.comment}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
