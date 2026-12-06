"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLoader } from "@/components/layout/route-loader";
import { safeNextPath } from "@/lib/auth-redirect";
import { ArrowLeft, ArrowRight, Loader2, Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { signInSchema } from "@/lib/validations";

type FormValues = { email: string; password: string };
type FieldErrors = Partial<Record<keyof FormValues, string>>;

export function SignInForm() {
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
    <main className="min-h-dvh bg-transparent">
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-4 py-12 sm:px-6">
        <div className="animate-auth">
          <div className="mb-12 flex flex-col items-center text-center">
            <Link href="/" className="inline-flex">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/clover.png" alt="clover" className="h-14 w-auto brightness-0" />
            </Link>
            <p className="mt-4 text-sm text-muted-foreground">Grow together. Prosper together.</p>
          </div>

          <div className="mb-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">
              Welcome back
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Sign in to Clover</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Continue to your opportunities, offers and portfolio.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-7">
            <FormField label="Email address" htmlFor="signin-email" error={errors.email} required>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="signin-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="h-12 rounded-full border-black/20 bg-white/50 pl-11"
                  value={values.email}
                  onChange={(event) => update("email", event.target.value)}
                  aria-invalid={Boolean(errors.email)}
                />
              </div>
            </FormField>

            <FormField label="Password" htmlFor="signin-password" error={errors.password} required>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="signin-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="h-12 rounded-full border-black/20 bg-white/50 pl-11"
                  value={values.password}
                  onChange={(event) => update("password", event.target.value)}
                  aria-invalid={Boolean(errors.password)}
                />
              </div>
            </FormField>

            <Button type="submit" className="h-12 w-full" disabled={loading}>
              {loading ? <Loader2 className="size-4 animate-spin" /> : null}
              {loading ? "Signing in…" : "Sign in"}
              {!loading ? <ArrowRight className="size-4" /> : null}
            </Button>
          </form>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-black/15 pt-6 text-sm">
            <p className="text-muted-foreground">
              New to Clover?{" "}
              <Link href="/signup" className="font-medium text-foreground hover:underline">
                Create an account
              </Link>
            </p>
            <Button asChild variant="ghost" size="sm">
              <Link href="/">
                <ArrowLeft /> Back to home
              </Link>
            </Button>
          </div>

          <p className="mt-10 text-center text-xs text-muted-foreground">
            Invested funds are held in escrow and only released when both parties agree.
          </p>
        </div>
      </div>
    </main>
  );
}
