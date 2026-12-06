"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  Bell,
  ChevronRight,
  CircleHelp,
  FileText,
  KeyRound,
  Loader2,
  LogOut,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import { PrimaryButton } from "@/components/mobile/primary-button";
import { Avatar } from "@/components/ui/avatar";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

type DialogKey = "personal" | "security" | "kyc" | "notifications" | "legal" | null;
type Prefs = {
  investments: boolean;
  disbursements: boolean;
  messages: boolean;
  digest: boolean;
};

const prefItems: { key: keyof Prefs; label: string; description: string }[] = [
  { key: "investments", label: "Investment updates", description: "New investments and returns" },
  { key: "disbursements", label: "Disbursement votes", description: "Requests that need your vote" },
  { key: "messages", label: "Offers & messages", description: "Negotiation activity" },
  { key: "digest", label: "Weekly email digest", description: "A summary of your account" },
];

function ProfileRow({
  icon: Icon,
  label,
  value,
  href,
  onClick,
  badge,
  destructive = false,
}: {
  icon: LucideIcon;
  label: string;
  value?: string;
  href?: string;
  onClick?: () => void;
  badge?: React.ReactNode;
  destructive?: boolean;
}) {
  const inner = (
    <>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          destructive ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-700"
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm font-semibold", destructive && "text-red-600")}>
          {label}
        </span>
        {value ? (
          <span className="mt-0.5 block truncate text-[11px] text-slate-400">{value}</span>
        ) : null}
      </span>
      {badge}
      <ChevronRight className="size-4 shrink-0 text-slate-300" />
    </>
  );
  const className =
    "flex w-full items-center gap-3 rounded-[20px] border border-black/5 bg-white/70 px-4 py-3.5 text-left shadow-[0_6px_18px_rgba(16,80,48,0.04)] transition-colors hover:bg-white";

  if (href) {
    return (
      <Link href={href} className={className}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {inner}
    </button>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-black/5 py-2.5 last:border-0">
      <span className="shrink-0 text-xs text-slate-500">{label}</span>
      <span className="max-w-[62%] break-words text-right text-xs font-medium text-foreground">
        {value || "Not provided"}
      </span>
    </div>
  );
}

export function MobileProfile({ profile }: { profile: Profile }) {
  const router = useRouter();
  const { toast } = useToast();
  const [dialog, setDialog] = React.useState<DialogKey>(null);
  const [resetLoading, setResetLoading] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);
  const [prefsLoaded, setPrefsLoaded] = React.useState(false);
  const [prefs, setPrefs] = React.useState<Prefs>({
    investments: true,
    disbursements: true,
    messages: true,
    digest: false,
  });

  const storageKey = `clover:notification-prefs:${profile.id}`;

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Prefs>;
        setPrefs((current) => ({ ...current, ...parsed }));
      }
    } catch {
      // Ignore unavailable or malformed local storage.
    }
    setPrefsLoaded(true);
  }, [storageKey]);

  React.useEffect(() => {
    if (!prefsLoaded) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(prefs));
    } catch {
      // Preferences still work for this session.
    }
  }, [prefs, prefsLoaded, storageKey]);

  const username = profile.email.split("@")[0] || profile.email;
  const enabledCount = Object.values(prefs).filter(Boolean).length;
  const kycLabel = profile.kyc_status.replace(/_/g, " ");

  const verification =
    profile.kyc_status === "verified"
      ? { label: "Verified", className: "bg-emerald-50 text-emerald-700" }
      : profile.kyc_status === "pending"
        ? { label: "Verification pending", className: "bg-amber-50 text-amber-700" }
        : profile.kyc_status === "rejected"
          ? { label: "Verification rejected", className: "bg-red-50 text-red-700" }
          : { label: "Not verified", className: "bg-slate-100 text-slate-600" };

  async function sendPasswordReset() {
    setResetLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(profile.email, {
        redirectTo: `${window.location.origin}/signin`,
      });
      if (error) {
        toast({ title: "Couldn't send reset email", description: error.message, variant: "error" });
      } else {
        toast({
          title: "Reset email sent",
          description: `Check ${profile.email} for the password reset link.`,
          variant: "success",
        });
      }
    } catch (cause) {
      toast({
        title: "Couldn't send reset email",
        description: cause instanceof Error ? cause.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setResetLoading(false);
    }
  }

  async function logOut() {
    setLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/signin");
      router.refresh();
    } catch (cause) {
      toast({
        title: "Couldn't sign out",
        description: cause instanceof Error ? cause.message : "Please try again.",
        variant: "error",
      });
      setLoggingOut(false);
    }
  }

  const dialogTitle: Record<Exclude<DialogKey, null>, string> = {
    personal: "Personal information",
    security: "Security settings",
    kyc: "KYC information",
    notifications: "Notification preferences",
    legal: "Legal documents",
  };

  return (
    <div className="animate-page mx-auto w-full max-w-lg space-y-7 px-4 pb-10 pt-8">
      <div className="flex flex-col items-center text-center">
        <div className="relative">
          <Avatar
            name={profile.full_name}
            src={profile.avatar_url}
            className="size-24 border-4 border-white text-2xl shadow-[0_12px_30px_rgba(6,78,34,0.18)]"
          />
          {profile.kyc_status === "verified" ? (
            <span className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full bg-emerald-600 text-white ring-4 ring-white">
              <BadgeCheck className="size-4" />
            </span>
          ) : null}
        </div>
        <h1 className="mt-4 text-xl font-bold tracking-tight text-foreground">
          {profile.full_name}
        </h1>
        <p className="mt-1 text-xs font-medium text-emerald-700">@{username}</p>
        <p className="mt-1 text-xs text-slate-400">{profile.email}</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full border border-black/5 bg-white/70 px-3 py-1 text-[11px] font-semibold capitalize text-slate-600">
            {profile.role} account
          </span>
          <span
            className={cn(
              "rounded-full px-3 py-1 text-[11px] font-semibold",
              verification.className
            )}
          >
            {verification.label}
          </span>
        </div>
        <p className="mt-3 text-[11px] text-slate-400">Member since {formatDate(profile.created_at)}</p>
      </div>

      <section className="space-y-2.5">
        <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
          Account
        </p>
        <ProfileRow
          icon={UserRound}
          label="Personal information"
          value="Name, contact and bank details"
          onClick={() => setDialog("personal")}
        />
        <ProfileRow
          icon={KeyRound}
          label="Security settings"
          value="Password and account access"
          onClick={() => setDialog("security")}
        />
        <ProfileRow
          icon={BadgeCheck}
          label="KYC information"
          value={kycLabel}
          onClick={() => setDialog("kyc")}
          badge={
            <span
              className={cn(
                "mr-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                verification.className
              )}
            >
              {verification.label}
            </span>
          }
        />
        <ProfileRow
          icon={Bell}
          label="Notification preferences"
          value={`${enabledCount} of ${prefItems.length} enabled`}
          onClick={() => setDialog("notifications")}
        />
      </section>

      <section className="space-y-2.5">
        <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
          More
        </p>
        <ProfileRow
          icon={CircleHelp}
          label="Help & support"
          value="Disputes and assistance"
          href="/disputes"
        />
        <ProfileRow
          icon={FileText}
          label="Legal documents"
          value="Terms, privacy and escrow rules"
          onClick={() => setDialog("legal")}
        />
      </section>

      <section className="space-y-2.5">
        <ProfileRow
          icon={LogOut}
          label="Log out"
          value={loggingOut ? "Signing out…" : "End your Clover session"}
          destructive
          onClick={() => void logOut()}
        />
      </section>

      <p className="pb-2 text-center text-[11px] leading-relaxed text-slate-400">
        Clover is a test platform. Please don&apos;t use real sensitive credentials.
      </p>

      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        title={dialog ? dialogTitle[dialog] : ""}
        description={
          dialog === "personal"
            ? "The details attached to your Clover account."
            : dialog === "security"
              ? "Manage your password and sign-in."
              : dialog === "kyc"
                ? "Your identity verification status."
                : dialog === "notifications"
                  ? "Choose what you hear about. Saved on this device."
                  : dialog === "legal"
                    ? "Terms, privacy and escrow rules for this demo."
                    : undefined
        }
      >
        {dialog === "personal" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-black/5 bg-white/60 px-4 py-1">
              <DetailRow label="Full name" value={profile.full_name} />
              <DetailRow label="Username" value={`@${username}`} />
              <DetailRow label="Email" value={profile.email} />
              <DetailRow label="Phone" value={profile.phone} />
              <DetailRow label="Date of birth" value={profile.date_of_birth} />
              <DetailRow
                label="Location"
                value={[profile.city, profile.state].filter(Boolean).join(", ") || null}
              />
              <DetailRow label="Address" value={profile.address} />
              <DetailRow label="Bank" value={profile.bank_name} />
              <DetailRow
                label="Account number"
                value={
                  profile.bank_account_number
                    ? `•••• ${profile.bank_account_number.slice(-4)}`
                    : null
                }
              />
              <DetailRow label="Account name" value={profile.bank_account_name} />
            </div>
            <Link
              href="/onboarding"
              onClick={() => setDialog(null)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              Update your details <ChevronRight className="size-3.5" />
            </Link>
          </div>
        ) : null}

        {dialog === "security" ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl bg-emerald-50/80 p-4 text-emerald-900">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" />
              <p className="text-xs leading-relaxed">
                You sign in with your email and password. Sessions are managed securely by Supabase
                Auth.
              </p>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Need a new password? We&apos;ll send a reset link to{" "}
              <span className="font-semibold text-foreground">{profile.email}</span>.
            </p>
            <PrimaryButton onClick={() => void sendPasswordReset()} disabled={resetLoading}>
              {resetLoading ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Sending…
                </>
              ) : (
                "Send password reset email"
              )}
            </PrimaryButton>
          </div>
        ) : null}

        {dialog === "kyc" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-black/5 bg-white/60 px-4 py-1">
              <DetailRow label="Status" value={kycLabel} />
              <DetailRow label="Submitted" value={profile.kyc_submitted_at ? formatDate(profile.kyc_submitted_at) : null} />
              <DetailRow label="Reviewed" value={profile.kyc_reviewed_at ? formatDate(profile.kyc_reviewed_at) : null} />
              <DetailRow label="ID type" value={profile.id_type} />
              <DetailRow label="Reason" value={profile.kyc_rejection_reason} />
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Verification is required before you can receive disbursements. You can review or
              resubmit your details in onboarding.
            </p>
            <Link
              href="/onboarding"
              onClick={() => setDialog(null)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              Go to KYC onboarding <ChevronRight className="size-3.5" />
            </Link>
          </div>
        ) : null}

        {dialog === "notifications" ? (
          <div className="space-y-2">
            {prefItems.map((item) => {
              const enabled = prefs[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => setPrefs((current) => ({ ...current, [item.key]: !enabled }))}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-black/5 bg-white/60 p-3.5 text-left"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">{item.label}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">{item.description}</span>
                  </span>
                  <span
                    className={cn(
                      "relative h-6 w-11 shrink-0 rounded-full transition-colors",
                      enabled ? "bg-emerald-600" : "bg-slate-200"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 size-5 rounded-full bg-white shadow transition-all",
                        enabled ? "left-[22px]" : "left-0.5"
                      )}
                    />
                  </span>
                </button>
              );
            })}
            <p className="pt-1 text-[11px] text-slate-400">
              {enabledCount} of {prefItems.length} enabled · saved on this device.
            </p>
          </div>
        ) : null}

        {dialog === "legal" ? (
          <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1 text-xs leading-relaxed text-muted-foreground">
            <div>
              <h3 className="mb-1 text-sm font-semibold text-foreground">Terms of use</h3>
              <p>
                Clover is a demonstration platform for offchain peer-to-peer investment in small
                agro businesses. Listings, offers, investments and balances shown here are for
                testing and do not constitute a regulated financial service or investment advice.
              </p>
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold text-foreground">Privacy</h3>
              <p>
                We store the profile and verification details you provide to operate the demo.
                Bank and ID details are used only to simulate verification and disbursement flows.
                Please do not enter real sensitive credentials.
              </p>
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold text-foreground">Escrow & funds</h3>
              <p>
                Funds committed to an opportunity are held until both parties agree on terms.
                Rejected negotiations return those funds to the investor&apos;s available balance.
                Disbursements from farmer escrow require investor approval.
              </p>
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold text-foreground">Payments</h3>
              <p>
                Deposits are processed through Paystack in test mode. No real money is charged,
                withdrawn or transferred by this demo.
              </p>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
