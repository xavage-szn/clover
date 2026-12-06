"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Banknote,
  Check,
  Clock3,
  LayoutDashboard,
  Loader2,
  Scale,
  ShieldCheck,
  Sprout,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
  UsersRound,
  Vote,
  X,
  type LucideIcon,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { NIGERIAN_BANKS } from "@/lib/constants";
import { disbursementRequestSchema, voteSchema } from "@/lib/validations";
import { cn, formatCurrency, timeRemaining } from "@/lib/utils";
import type {
  DisbursementStatus,
  DisputeStatus,
  Listing,
  VoteChoice,
} from "@/lib/types";
import {
  disputeResolutionAction,
  kycDecisionAction,
  listingDecisionAction,
  runPayoutAction,
  type ActionResult,
} from "../admin/admin-actions";

/**
 * Shared interactive pieces for disbursements and the admin console.
 * Server-only mutations live in `../admin/admin-actions`; everything here is
 * just the client surface that calls them and reports the result in plain English.
 */

type RpcResponse = { data: unknown; error: { message: string } | null };
type RpcCapable = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<RpcResponse>;
};

async function callRpc<T>(
  supabase: unknown,
  fn: string,
  args: Record<string, unknown>
): Promise<{ data: T | null; error: string | null }> {
  const { data, error } = await (supabase as RpcCapable).rpc(fn, args);
  return { data: (data ?? null) as T | null, error: error?.message ?? null };
}

function explain(error: string | null) {
  if (!error) return "";
  const text = error.toLowerCase();
  if (text.includes("uncommitted"))
    return "That amount is more than the uncommitted funds for this opportunity. Try a smaller amount.";
  if (text.includes("do not own")) return "You can only request funds from an opportunity you created.";
  if (text.includes("cannot be disbursed"))
    return "This opportunity is not ready for disbursement yet.";
  if (text.includes("only investors"))
    return "Only investors in this opportunity can vote on its proposals.";
  if (text.includes("voting period") || text.includes("voting is closed"))
    return "Voting has already closed for this proposal.";
  if (text.includes("not authenticated"))
    return "Your session has expired. Please sign in again.";
  return error;
}

function issueMap(error: { issues: { path: (string | number)[]; message: string }[] }) {
  const next: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!next[key]) next[key] = issue.message;
  }
  return next;
}

/** Live countdown that does not cause a server/client hydration mismatch. */
export function TimeLeft({ deadline, className }: { deadline: string; className?: string }) {
  const [label, setLabel] = React.useState("");
  React.useEffect(() => {
    const update = () => setLabel(timeRemaining(deadline));
    update();
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [deadline]);
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <Clock3 className="size-3.5" />
      {label || "Calculating…"}
    </span>
  );
}

export function DisbursementRequestForm({
  listings,
  defaultBankName = "",
  defaultAccountNumber = "",
  defaultAccountName = "",
}: {
  listings: (Pick<Listing, "id" | "title" | "amount_raised"> & { pool_value?: number })[];
  defaultBankName?: string | null;
  defaultAccountNumber?: string | null;
  defaultAccountName?: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [listingId, setListingId] = React.useState(listings[0]?.id ?? "");
  const [amount, setAmount] = React.useState("");
  const [purpose, setPurpose] = React.useState("");
  const [bankName, setBankName] = React.useState(defaultBankName ?? "");
  const [accountNumber, setAccountNumber] = React.useState(defaultAccountNumber ?? "");
  const [accountName, setAccountName] = React.useState(defaultAccountName ?? "");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [generalError, setGeneralError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const selected = listings.find((item) => item.id === listingId);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setGeneralError("");

    const parsed = disbursementRequestSchema.safeParse({
      listing_id: listingId,
      amount,
      purpose,
      bank_name: bankName,
      bank_account_number: accountNumber,
      bank_account_name: accountName,
    });
    if (!parsed.success) {
      setErrors(issueMap(parsed.error));
      return;
    }

    setBusy(true);
    try {
      // The generated Database type has no Relationships key, so supabase-js
      // narrows typed rows to never. The unparameterised client keeps rows usable.
      const supabase = createClient() as unknown as SupabaseClient;
      const { data, error } = await callRpc<string>(supabase, "request_disbursement", {
        p_listing_id: parsed.data.listing_id,
        p_amount: parsed.data.amount,
        p_purpose: parsed.data.purpose,
        p_bank_name: parsed.data.bank_name,
        p_bank_account_number: parsed.data.bank_account_number,
        p_bank_account_name: parsed.data.bank_account_name,
      });
      if (error || !data) {
        setGeneralError(
          error ? explain(error) : "We couldn't create the proposal. Please try again."
        );
        return;
      }
      toast({
        title: "Proposal sent to investors",
        description: "Investors can now vote on how much of the funds to release.",
        variant: "success",
      });
      setAmount("");
      setPurpose("");
      router.push(`/disbursements/${data}`);
      router.refresh();
    } catch (err) {
      setGeneralError(
        err instanceof Error ? explain(err.message) : "We couldn't send the proposal. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {generalError ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {generalError}
        </p>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label="Opportunity"
          htmlFor="disbursement-listing"
          required
          error={errors.listing_id}
          hint={selected ? `${formatCurrency(selected.pool_value ?? selected.amount_raised)} in the project pool` : undefined}
        >
          <Select
            id="disbursement-listing"
            value={listingId}
            onChange={(event) => setListingId(event.target.value)}
            aria-invalid={Boolean(errors.listing_id)}
          >
            {listings.map((listing) => (
              <option key={listing.id} value={listing.id}>
                {listing.title}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField
          label="Amount to release"
          htmlFor="disbursement-amount"
          required
          error={errors.amount}
          hint="Investors vote on the amount, and it must fit the uncommitted funds."
        >
          <Input
            id="disbursement-amount"
            type="number"
            min={1000}
            step="1"
            inputMode="numeric"
            placeholder="₦0.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={Boolean(errors.amount)}
          />
        </FormField>
      </div>

      <FormField
        label="What will the funds be used for?"
        htmlFor="disbursement-purpose"
        required
        error={errors.purpose}
        hint="Be specific — investors vote based on this explanation."
      >
        <Textarea
          id="disbursement-purpose"
          rows={4}
          maxLength={500}
          placeholder="e.g. Purchase 40 bags of fertiliser and pay casual labour for the planting season"
          value={purpose}
          onChange={(event) => setPurpose(event.target.value)}
          aria-invalid={Boolean(errors.purpose)}
        />
      </FormField>

      <Separator />

      <div className="grid gap-5 sm:grid-cols-3">
        <FormField label="Bank" htmlFor="disbursement-bank" required error={errors.bank_name}>
          <Select
            id="disbursement-bank"
            value={bankName}
            onChange={(event) => setBankName(event.target.value)}
            placeholder="Select bank"
            aria-invalid={Boolean(errors.bank_name)}
          >
            {NIGERIAN_BANKS.map((bank) => (
              <option key={bank} value={bank}>
                {bank}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="Account number"
          htmlFor="disbursement-account-number"
          required
          error={errors.bank_account_number}
        >
          <Input
            id="disbursement-account-number"
            inputMode="numeric"
            maxLength={10}
            placeholder="10 digits"
            value={accountNumber}
            onChange={(event) => setAccountNumber(event.target.value)}
            aria-invalid={Boolean(errors.bank_account_number)}
          />
        </FormField>
        <FormField
          label="Account name"
          htmlFor="disbursement-account-name"
          required
          error={errors.bank_account_name}
        >
          <Input
            id="disbursement-account-name"
            placeholder="Name on the account"
            value={accountName}
            onChange={(event) => setAccountName(event.target.value)}
            aria-invalid={Boolean(errors.bank_account_name)}
          />
        </FormField>
      </div>

      <Button type="submit" disabled={busy || listings.length === 0} className="w-full sm:w-auto">
        {busy ? <Loader2 className="animate-spin" /> : <Vote />}
        {busy ? "Sending proposal…" : "Send proposal to investors"}
      </Button>
    </form>
  );
}

export function DisbursementActions({
  requestId,
  status,
  votingEndsAt,
  userVote,
  canVote,
}: {
  requestId: string;
  status: DisbursementStatus;
  votingEndsAt: string;
  userVote: VoteChoice | null;
  canVote: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState<"approve" | "reject" | "finalize" | null>(null);
  const [closed, setClosed] = React.useState(false);

  React.useEffect(() => {
    const update = () => setClosed(Date.now() >= new Date(votingEndsAt).getTime());
    update();
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [votingEndsAt]);

  async function vote(choice: VoteChoice) {
    const parsed = voteSchema.safeParse({ request_id: requestId, vote: choice });
    if (!parsed.success) {
      toast({ title: "We couldn't record that vote", description: explain("Invalid proposal"), variant: "error" });
      return;
    }
    setBusy(choice);
    try {
      // The generated Database type has no Relationships key, so supabase-js
      // narrows typed rows to never. The unparameterised client keeps rows usable.
      const supabase = createClient() as unknown as SupabaseClient;
      const { error } = await callRpc<void>(supabase, "cast_vote", {
        p_request_id: parsed.data.request_id,
        p_vote: parsed.data.vote,
      });
      if (error) {
        toast({ title: "Vote not recorded", description: explain(error), variant: "error" });
        return;
      }
      toast({
        title: "Vote recorded",
        description: choice === "approve" ? "You approved this proposal." : "You rejected this proposal.",
        variant: "success",
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Vote not recorded",
        description: err instanceof Error ? explain(err.message) : "Please try again.",
        variant: "error",
      });
    } finally {
      setBusy(null);
    }
  }

  async function finalize() {
    setBusy("finalize");
    try {
      // The generated Database type has no Relationships key, so supabase-js
      // narrows typed rows to never. The unparameterised client keeps rows usable.
      const supabase = createClient() as unknown as SupabaseClient;
      const { data, error } = await callRpc<string>(supabase, "finalize_disbursement", {
        p_request_id: requestId,
      });
      if (error) {
        toast({ title: "Couldn't finalise the vote", description: explain(error), variant: "error" });
        return;
      }
      toast({
        title: data === "disbursed" || data === "approved" ? "Proposal approved" : "Proposal rejected",
        description:
          data === "disbursed" || data === "approved"
            ? "The funds were credited to the farmer's available balance."
            : "The vote did not reach more than half of all investors.",
        variant: data === "disbursed" || data === "approved" ? "success" : "info",
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Couldn't finalise the vote",
        description: err instanceof Error ? explain(err.message) : "Please try again.",
        variant: "error",
      });
    } finally {
      setBusy(null);
    }
  }

  if (status !== "pending") {
    return (
      <div className="rounded-md border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
        Voting is closed. This proposal was{" "}
        <span className="font-medium text-foreground">{status === "disbursed" ? "approved and paid out" : status}</span>.
      </div>
    );
  }

  if (closed) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          The voting window has ended. Finalise the vote to count the votes and publish the result.
        </p>
        <Button onClick={finalize} disabled={busy === "finalize"} className="w-full">
          {busy === "finalize" ? <Loader2 className="animate-spin" /> : <Check />}
          {busy === "finalize" ? "Counting votes…" : "Finalise vote"}
        </Button>
      </div>
    );
  }

  if (!canVote) {
    return (
      <p className="rounded-md border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
        Only investors with an active investment in this opportunity can vote.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Every investor has one vote, whatever the amount invested. You can change it until voting closes.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant={userVote === "approve" ? "default" : "outline"}
          onClick={() => vote("approve")}
          disabled={busy !== null}
        >
          {busy === "approve" ? <Loader2 className="animate-spin" /> : <ThumbsUp />}
          {userVote === "approve" ? "Approved" : "Approve"}
        </Button>
        <Button
          variant={userVote === "reject" ? "destructive" : "outline"}
          onClick={() => vote("reject")}
          disabled={busy !== null}
        >
          {busy === "reject" ? <Loader2 className="animate-spin" /> : <ThumbsDown />}
          {userVote === "reject" ? "Rejected" : "Reject"}
        </Button>
      </div>
    </div>
  );
}

/* ── Admin console client controls ─────────────────────────────────────────── */

export function AdminNav() {
  const pathname = usePathname();
  const links: { href: string; label: string; icon: LucideIcon }[] = [
    { href: "/admin", label: "Overview", icon: LayoutDashboard },
    { href: "/admin/users", label: "Users", icon: UsersRound },
    { href: "/admin/listings", label: "Listings", icon: Sprout },
    { href: "/admin/investments", label: "Investments", icon: TrendingUp },
    { href: "/admin/disputes", label: "Disputes", icon: Scale },
  ];
  return (
    <nav className="no-scrollbar flex gap-1 overflow-x-auto border-b">
      {links.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
              active
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function DecisionDialog({
  label,
  title,
  description,
  reasonLabel,
  requireReason,
  submit,
  variant,
  icon: Icon,
}: {
  label: string;
  title: string;
  description: string;
  reasonLabel: string;
  requireReason: boolean;
  submit: (reason: string) => Promise<ActionResult>;
  variant: "default" | "outline" | "destructive";
  icon: LucideIcon;
}) {
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const router = useRouter();
  const { toast } = useToast();

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const result = await submit(reason);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast({ title: "Action completed", description: result.message, variant: "success" });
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
      <Button size="sm" variant={variant} onClick={() => setOpen(true)}>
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
          <FormField label={reasonLabel} htmlFor="decision-reason" error={error} required={requireReason}>
            <Textarea
              id="decision-reason"
              rows={4}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={requireReason ? "Explain what needs to change" : "Optional note for the audit log"}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button size="sm" onClick={confirm} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Icon />}
              {busy ? "Saving…" : label}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function KycDecisionButton({
  userId,
  fullName,
  decision,
}: {
  userId: string;
  fullName: string;
  decision: "verified" | "rejected";
}) {
  const approve = decision === "verified";
  return (
    <DecisionDialog
      label={approve ? "Approve" : "Reject"}
      title={approve ? "Approve this KYC record?" : "Reject this KYC record?"}
      description={`${fullName} will see the outcome on their profile.`}
      reasonLabel={approve ? "Review note (optional)" : "Reason for rejection"}
      requireReason={!approve}
      submit={(reason) => kycDecisionAction(userId, decision, reason)}
      variant={approve ? "default" : "outline"}
      icon={approve ? Check : X}
    />
  );
}

export function ListingDecisionButton({
  listingId,
  title,
  decision,
}: {
  listingId: string;
  title: string;
  decision: "active" | "rejected";
}) {
  const approve = decision === "active";
  return (
    <DecisionDialog
      label={approve ? "Approve" : "Reject"}
      title={approve ? "Publish this opportunity?" : "Reject this opportunity?"}
      description={title}
      reasonLabel={approve ? "Review note (optional)" : "Reason for rejection"}
      requireReason={!approve}
      submit={(reason) => listingDecisionAction(listingId, decision, reason)}
      variant={approve ? "default" : "outline"}
      icon={approve ? Check : X}
    />
  );
}

export function DisputeResolveButton({
  disputeId,
  subject,
}: {
  disputeId: string;
  subject: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [status, setStatus] = React.useState<"resolved" | "closed">("resolved");
  const [resolution, setResolution] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const router = useRouter();
  const { toast } = useToast();

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const result = await disputeResolutionAction(disputeId, { status, resolution });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast({ title: "Dispute updated", description: result.message, variant: "success" });
      setOpen(false);
      setResolution("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Scale />
        Review
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setError("");
            setResolution("");
          }
        }}
        title="Resolve this dispute"
        description={subject}
      >
        <div className="space-y-4">
          <FormField label="Outcome" htmlFor="dispute-status">
            <Select
              id="dispute-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as "resolved" | "closed")}
            >
              <option value="resolved">Resolved — action was taken</option>
              <option value="closed">Closed — no further action</option>
            </Select>
          </FormField>
          <FormField
            label="Resolution"
            htmlFor="dispute-resolution"
            required
            error={error}
            hint="Write what happened and what the user should expect next."
          >
            <Textarea
              id="dispute-resolution"
              rows={5}
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
              placeholder="Explain the decision and any steps taken…"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button size="sm" onClick={submit} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Check />}
              {busy ? "Saving…" : "Save outcome"}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function RunPayoutButton({
  requestId,
  amount,
  destination,
}: {
  requestId: string;
  amount: number;
  destination: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const router = useRouter();
  const { toast } = useToast();

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const result = await runPayoutAction(requestId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast({ title: "Payout started", description: result.message, variant: "success" });
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Banknote />
        Run payout
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setError("");
        }}
        title="Send this payout?"
        description="The transfer goes to the bank account on the approved proposal. Check the details before continuing."
      >
        <div className="space-y-4">
          <div className="rounded-md border bg-muted/30 p-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Amount</span>
              <span className="font-semibold">{formatCurrency(amount)}</span>
            </div>
            <div className="mt-2 flex justify-between gap-4">
              <span className="text-muted-foreground">Destination</span>
              <span className="text-right font-medium">{destination}</span>
            </div>
          </div>
          {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button size="sm" onClick={pay} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
              {busy ? "Sending…" : "Confirm transfer"}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}


