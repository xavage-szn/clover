import { requireAdminPage } from "@/lib/admin/guard";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ShieldAlert, Star, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { RiskBadge } from "@/components/admin/risk-badge";
import { StarRating } from "@/components/reviews/star-rating";
import { averageRating } from "@/lib/admin/risk";
import { loadRisk } from "@/lib/admin/risk-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";
import { removeReviewAction } from "../platform-actions";

export const dynamic = "force-dynamic";

export default async function AdminReviewsPage() {
  await requireAdminPage();
  const admin = createAdminClient() as unknown as SupabaseClient;
  const { projects, farmers, reviews } = await loadRisk(admin);

  const reviewerIds = Array.from(new Set(reviews.map((review) => review.reviewer_id)));
  const farmerIds = farmers.map((farmer) => farmer.farmerId);
  const peopleIds = Array.from(new Set([...reviewerIds, ...farmerIds]));
  const { data: people } = peopleIds.length
    ? await admin.from("profiles").select("id, full_name").in("id", peopleIds)
    : { data: [] };
  const nameById = new Map(((people ?? []) as { id: string; full_name: string }[]).map((person) => [person.id, person.full_name]));
  const titleById = new Map(projects.map((project) => [project.listing.id, project.listing.title]));

  const average = averageRating(reviews.map((review) => review.rating));
  const risky = [...projects].filter((project) => project.listing.status !== "pending_review").sort((a, b) => b.risk.score - a.risk.score);
  const riskyFarmers = [...farmers].sort((a, b) => b.risk.score - a.risk.score);
  const highRisk = projects.filter((project) => project.risk.level === "high").length;

  const projectsTab =
    risky.length === 0 ? (
      <EmptyState icon={Star} title="No projects yet" description="Scores appear as soon as projects are listed." />
    ) : (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Project</TableHead>
            <TableHead>Farmer</TableHead>
            <TableHead>Reviews</TableHead>
            <TableHead>Risk score</TableHead>
            <TableHead>Why</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {risky.slice(0, 100).map((project) => (
            <TableRow key={project.listing.id}>
              <TableCell className="max-w-64">
                <Link href={`/listings/${project.listing.id}`} className="block truncate font-medium hover:underline">
                  {project.listing.title}
                </Link>
                <p className="text-xs capitalize text-muted-foreground">{project.listing.status.replace("_", " ")}</p>
              </TableCell>
              <TableCell>{nameById.get(project.listing.farmer_id) ?? "—"}</TableCell>
              <TableCell>
                {project.average === null ? (
                  <span className="text-xs text-muted-foreground">None yet</span>
                ) : (
                  <div className="flex items-center gap-2">
                    <StarRating value={Math.round(project.average)} size="sm" />
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {project.average.toFixed(1)} ({project.reviewCount})
                    </span>
                  </div>
                )}
              </TableCell>
              <TableCell>
                <RiskBadge risk={project.risk} />
              </TableCell>
              <TableCell className="max-w-72 text-xs text-muted-foreground">
                {project.risk.parts
                  .filter((part) => part.points >= 25)
                  .map((part) => `${part.label}: ${part.detail}`)
                  .join(" · ") || "No warning signs"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );

  const farmersTab =
    riskyFarmers.length === 0 ? (
      <EmptyState icon={Star} title="No farmers scored yet" description="Farmers are scored across all their projects." />
    ) : (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Farmer</TableHead>
            <TableHead>Projects</TableHead>
            <TableHead>Reviews</TableHead>
            <TableHead>Risk score</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {riskyFarmers.slice(0, 100).map((farmer) => (
            <TableRow key={farmer.farmerId}>
              <TableCell className="font-medium">{nameById.get(farmer.farmerId) ?? "—"}</TableCell>
              <TableCell className="tabular-nums">{farmer.projects}</TableCell>
              <TableCell>
                {farmer.average === null ? (
                  <span className="text-xs text-muted-foreground">None yet</span>
                ) : (
                  <span className="text-sm tabular-nums">
                    {farmer.average.toFixed(1)} ★ ({farmer.reviewCount})
                  </span>
                )}
              </TableCell>
              <TableCell>
                <RiskBadge risk={farmer.risk} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );

  const reviewsTab =
    reviews.length === 0 ? (
      <EmptyState icon={Star} title="No reviews yet" description="Investors and farmers can review a project while it runs and after it matures." />
    ) : (
      <ul className="divide-y divide-black/10 border-y border-black/10">
        {reviews.slice(0, 60).map((review) => (
          <li key={review.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <StarRating value={review.rating} size="sm" />
                <span className="text-sm font-medium">{nameById.get(review.reviewer_id) ?? "Someone"}</span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] capitalize text-muted-foreground">
                  {review.reviewer_role}
                </span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                  {review.phase === "after" ? "After maturity" : "While invested"}
                </span>
              </div>
              <Link href={`/listings/${review.listing_id}`} className="mt-1 block truncate text-sm text-muted-foreground hover:underline">
                {titleById.get(review.listing_id) ?? "Project"} · {formatDateTime(review.created_at)}
              </Link>
              {review.comment ? <p className="mt-1.5 text-sm">{review.comment}</p> : null}
            </div>
            <ConfirmAction
              label="Remove"
              title="Remove this review?"
              description="The review disappears from the project and the risk score is recalculated."
              variant="outline"
              submit={() => removeReviewAction(review.id)}
              icon={Trash2}
            />
          </li>
        ))}
      </ul>
    );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Average rating" value={average === null ? "—" : `${average.toFixed(1)} / 5`} hint={`${reviews.length} reviews`} icon={Star} />
        <StatCard label="High-risk projects" value={String(highRisk)} hint="Score of 60 or more" icon={ShieldAlert} />
        <StatCard label="Farmers scored" value={String(farmers.length)} hint="Across all their projects" icon={Star} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Reviews and risk</CardTitle>
          <CardDescription>
            Risk runs from 0 (safe) to 100 (risky). It blends investor ratings (45%), disputes (25%), rejected funding
            requests (20%) and pool health (10%). Projects with no reviews start from a neutral score.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs
            tabs={[
              { value: "projects", label: `Projects (${risky.length})`, content: projectsTab },
              { value: "farmers", label: `Farmers (${riskyFarmers.length})`, content: farmersTab },
              { value: "reviews", label: `Latest reviews (${reviews.length})`, content: reviewsTab },
            ]}
          />
        </CardContent>
      </Card>
    </div>
  );
}
