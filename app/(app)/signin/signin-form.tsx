"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Lock, Mail, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { signInSchema } from "@/lib/validations";

type FormValues = { email: string; password: string };
type FieldErrors = Partial<Record<keyof FormValues, string>>;

export function SignInForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [values, setValues] = React.useState<FormValues>({ email: "", password: "" });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    const message = new URLSearchParams(window.location.search).get("error");
    if (message) {
      toast({
        title: "We couldn't sign you in",
        description: message,
        variant: "error",
      });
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
      setErrors({
        email: fields.email?.[0],
        password: fields.password?.[0],
      });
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
      router.push("/");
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
    <main className="min-h-screen bg-transparent">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10 sm:px-6">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex size-11 items-center justify-center rounded-xl bg-foreground text-background shadow-sm">
            <Sprout className="size-6" />
          </div>
          <p className="mt-3 text-xl font-semibold tracking-tight">Clover</p>
          <p className="mt-1 text-sm text-muted-foreground">Grow together. Prosper together.</p>
        </div>

        <Card className="border-neutral-200 shadow-sm">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-2xl tracking-tight">Welcome back</CardTitle>
            <CardDescription>Sign in to continue to your Clover account.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <FormField label="Email address" htmlFor="signin-email" error={errors.email} required>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="signin-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="pl-9"
                    value={values.email}
                    onChange={(event) => update("email", event.target.value)}
                    aria-invalid={Boolean(errors.email)}
                  />
                </div>
              </FormField>

              <FormField label="Password" htmlFor="signin-password" error={errors.password} required>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="signin-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pl-9"
                    value={values.password}
                    onChange={(event) => update("password", event.target.value)}
                    aria-invalid={Boolean(errors.password)}
                  />
                </div>
              </FormField>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                Sign in
                {!loading ? <ArrowRight className="size-4" /> : null}
              </Button>
            </form>

            <p className="text-center text-sm text-muted-foreground">
              New to Clover?{" "}
              <Link href="/signup" className="font-medium text-foreground hover:underline">
                Create an account
              </Link>
            </p>
          </CardContent>
        </Card>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          Your investments are held in escrow and disbursed only with investor approval.
        </p>
      </div>
    </main>
  );
}
