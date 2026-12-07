"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole, ShieldCheck } from "lucide-react";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { adminSignInAction } from "@/app/(app)/admin/auth-actions";

/** The administrator sign-in. Anyone can open this page, but only the root admin gets in. */
export function AdminLogin({ signedInAs }: { signedInAs: string | null }) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await adminSignInAction(email, password);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      router.refresh();
    } catch {
      // The request can drop after the server has already signed you in, so check the session before giving up.
      router.refresh();
      setError("The connection dropped while signing in. If this page does not open the console, try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <CloverLogo height={34} />
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-700">
            <ShieldCheck className="size-3.5" />
            Administrator
          </span>
        </div>

        <form onSubmit={submit} className="space-y-5" noValidate>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Admin sign in</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Only the authorized administrator can sign in here. Other accounts are turned away.
            </p>
          </div>

          {signedInAs ? (
            <p className="border-l-2 border-amber-500 pl-3 text-xs text-muted-foreground">
              You are signed in on the site as {signedInAs}. That account does not have admin access.
            </p>
          ) : null}

          <label className="block space-y-1.5 text-sm font-medium">
            Email
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-11 w-full border-0 border-b border-black/25 bg-transparent px-0 text-sm outline-none transition-colors focus:border-emerald-600"
              required
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-11 w-full border-0 border-b border-black/25 bg-transparent px-0 text-sm outline-none transition-colors focus:border-emerald-600"
              required
            />
          </label>

          {error ? (
            <p className="text-sm font-medium text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-black text-sm font-semibold text-white transition-opacity disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <LockKeyhole className="size-4" />}
            {busy ? "Checking…" : "Sign in"}
          </button>

          <p className="text-center text-xs text-muted-foreground">
            The root admin is set up in Supabase by whoever manages the project.
          </p>
        </form>
      </div>
    </div>
  );
}
