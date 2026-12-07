"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLoader } from "@/components/layout/route-loader";
import { safeNextPath } from "@/lib/auth-redirect";
import { ArrowLeft, Loader2, Lock, Mail } from "lucide-react";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { PillInput } from "@/components/mobile/pill-input";
import { PrimaryButton } from "@/components/mobile/primary-button";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { signInSchema } from "@/lib/validations";

type FormValues = { email: string; password: string };
type FieldErrors = Partial<Record<keyof FormValues, string>>;

export function MobileSignIn() {
  const router = useRouter();
  const { navigate } = useLoader();
  const { toast } = useToast();
  const [values, setValues] = React.useState<FormValues>({ email: "", password: "" });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    const message = new URLSearchParams(window.location.search).get("error");
    if (message) {
      toast({ title: "We couldn't sign you in", description: message, variant: "error" });
    }
  }, [toast]);

  function update(field: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = signInSchema.safeParse(values);
    if (!parsed.success) {
      const fields = parsed.error.flatten().fieldErrors;
      setErrors({ email: fields.email?.[0], password: fields.password?.[0] });
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        toast({ title: "Sign in failed", description: error.message, variant: "error" });
        return;
      }

      // The admin console is its own place with its own sign-in. Administrators cannot use the site.
      const { data: signedIn } = await supabase.auth.getUser();
      const { data: profile } = signedIn.user
        ? await supabase.from("profiles").select("role").eq("id", signedIn.user.id).maybeSingle()
        : { data: null };
      if ((profile as { role?: string } | null)?.role === "admin") {
        await supabase.auth.signOut();
        toast({
          title: "Sign in failed",
          description: "Administrator accounts sign in at /admin, not here.",
          variant: "error",
        });
        return;
      }

      toast({ title: "Welcome back", description: "You're signed in to Clover.", variant: "success" });
      navigate();
      router.push(safeNextPath(window.location.search));
      router.refresh();
    } catch (error) {
      toast({
        title: "Something went wrong",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="fixed inset-0 z-50 overflow-y-auto bg-transparent">
      <div className="mx-auto flex min-h-full w-full max-w-[430px] flex-col px-6 pb-16 pt-7 sm:px-8">
        <header className="relative flex items-center justify-center">
          <Link
            href="/"
            aria-label="Back to home"
            className="absolute left-0 flex size-10 items-center justify-center rounded-full bg-white/80 text-slate-700 shadow-[0_4px_16px_rgba(16,80,48,0.08)] backdrop-blur transition hover:bg-white"
          >
            <ArrowLeft className="size-5" />
          </Link>
        </header>

        <div className="animate-auth flex flex-1 flex-col pt-14">
          <div className="flex justify-center">
            <CloverLogo height={56} />
          </div>

          <div className="mt-10 text-center">
            <h1 className="text-[28px] font-bold tracking-tight text-slate-900 sm:text-[32px]">
              Sign in to Clover
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-[13px] leading-relaxed text-slate-500">
              Welcome back. Continue to your opportunities, offers and portfolio.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-10 space-y-3.5">
            <PillInput
              icon={Mail}
              aria-label="Email address"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="Email address"
              value={values.email}
              onChange={(event) => update("email", event.target.value)}
              error={errors.email}
            />
            <PillInput
              icon={Lock}
              aria-label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="Password"
              value={values.password}
              onChange={(event) => update("password", event.target.value)}
              error={errors.password}
            />

            <div className="pt-5">
              <PrimaryButton type="submit" disabled={loading}>
                {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                {loading ? "Signing in…" : "Sign in"}
              </PrimaryButton>
            </div>
          </form>

          <p className="mt-8 text-center text-[12px] text-slate-500">
            New to Clover?{" "}
            <Link href="/signup" className="font-semibold text-emerald-700 hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
