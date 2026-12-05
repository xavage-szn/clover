"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  CreditCard,
  Hash,
  Landmark,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sprout,
  TrendingUp,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { ID_TYPES, NIGERIAN_BANKS, NIGERIAN_STATES } from "@/lib/constants";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { kycSchema } from "@/lib/validations";

type RoleChoice = "farmer" | "investor" | "";

type FormValues = {
  role: RoleChoice;
  full_name: string;
  phone: string;
  date_of_birth: string;
  address: string;
  city: string;
  state: string;
  id_type: string;
  id_number: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
};

type FieldErrors = Partial<Record<keyof FormValues, string>>;

const namePattern = /^[\p{L}][\p{L}\s'.-]{1,78}$/u;

const ROLE_OPTIONS = [
  {
    value: "farmer" as const,
    title: "I'm a farmer",
    description: "I'm seeking investment to grow my farm and reach more buyers.",
    Icon: Sprout,
  },
  {
    value: "investor" as const,
    title: "I'm an investor",
    description: "I want to fund verified farms and earn a return on my capital.",
    Icon: TrendingUp,
  },
];

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function OnboardingForm({
  fullName,
  email,
  hasProfile = false,
}: {
  fullName: string;
  email: string;
  hasProfile?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = React.useState<1 | 2>(1);
  const [values, setValues] = React.useState<FormValues>({
    role: "",
    full_name: fullName,
    phone: "",
    date_of_birth: "",
    address: "",
    city: "",
    state: "",
    id_type: "",
    id_number: "",
    bank_name: "",
    bank_account_number: "",
    bank_account_name: "",
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [loading, setLoading] = React.useState(false);
  const [done, setDone] = React.useState(false);

  const { minDate, maxDate } = React.useMemo(() => {
    const today = new Date();
    const oldest = new Date(today);
    oldest.setFullYear(oldest.getFullYear() - 100);
    const youngest = new Date(today);
    youngest.setFullYear(youngest.getFullYear() - 18);
    return { minDate: toDateInputValue(oldest), maxDate: toDateInputValue(youngest) };
  }, []);

  function update(field: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function inputProps(field: keyof FormValues) {
    return {
      id: `onboarding-${field}`,
      value: values[field],
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => update(field, event.target.value),
      "aria-invalid": Boolean(errors[field]),
    };
  }

  function selectProps(field: keyof FormValues) {
    return {
      id: `onboarding-${field}`,
      value: values[field],
      onChange: (event: React.ChangeEvent<HTMLSelectElement>) => update(field, event.target.value),
      "aria-invalid": Boolean(errors[field]),
    };
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values.role) {
      setStep(1);
      return;
    }

    const parsed = kycSchema.safeParse(values);
    const nameIsValid = namePattern.test(values.full_name.trim());
    const fields = parsed.success ? {} : parsed.error.flatten().fieldErrors;

    if (!parsed.success || !nameIsValid) {
      setErrors({
        full_name: nameIsValid ? undefined : "Enter your full name",
        phone: fields.phone?.[0],
        date_of_birth: fields.date_of_birth?.[0],
        address: fields.address?.[0],
        city: fields.city?.[0],
        state: fields.state?.[0],
        id_type: fields.id_type?.[0],
        id_number: fields.id_number?.[0],
        bank_name: fields.bank_name?.[0],
        bank_account_number: fields.bank_account_number?.[0],
        bank_account_name: fields.bank_account_name?.[0],
      });
      toast({
        title: "Check the highlighted fields",
        description: "A few details need your attention before we can finish setup.",
        variant: "error",
      });
      return;
    }

    setErrors({});
    setLoading(true);

    try {
      const data = parsed.data;
      const supabase = createClient();
      const args = {
        p_role: values.role,
        p_full_name: values.full_name.trim(),
        p_phone: data.phone,
        p_date_of_birth: data.date_of_birth,
        p_address: data.address,
        p_city: data.city,
        p_state: data.state,
        p_id_type: data.id_type,
        p_id_number: data.id_number,
        p_bank_name: data.bank_name,
        p_bank_account_number: data.bank_account_number,
        p_bank_account_name: data.bank_account_name,
      };

      // Existing accounts resubmit KYC; new accounts choose a role and complete setup.
      const rpcName = hasProfile ? "update_kyc" : "complete_onboarding";
      const rpcArgs = hasProfile
        ? {
            p_phone: args.p_phone,
            p_date_of_birth: args.p_date_of_birth,
            p_address: args.p_address,
            p_city: args.p_city,
            p_state: args.p_state,
            p_id_type: args.p_id_type,
            p_id_number: args.p_id_number,
            p_bank_name: args.p_bank_name,
            p_bank_account_number: args.p_bank_account_number,
            p_bank_account_name: args.p_bank_account_name,
          }
        : args;

      const { error } = await supabase.rpc(rpcName, rpcArgs as never);
      if (error) {
        toast({ title: "Setup failed", description: error.message, variant: "error" });
        return;
      }
      if (hasProfile) {
        await (supabase as unknown as SupabaseClient)
          .from("profiles")
          .update({ full_name: args.p_full_name })
          .eq("id", (await supabase.auth.getUser()).data.user?.id ?? "");
      }

      toast({ title: "You're all set", description: "Welcome to Clover.", variant: "success" });
      setDone(true);
      router.refresh();
      router.push("/");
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
      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center px-4 py-10 sm:px-6">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex size-11 items-center justify-center rounded-xl bg-foreground text-background shadow-sm">
            <Sprout className="size-6" />
          </div>
          <p className="mt-3 text-xl font-semibold tracking-tight">Clover</p>
          <p className="mt-1 text-sm text-muted-foreground">One last step before you begin.</p>
        </div>

        {done ? (
          <Card className="animate-scale-in border-neutral-200 shadow-sm">
            <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-secondary">
                <CheckCircle2 className="size-6" />
              </div>
              <p className="text-base font-semibold">Taking you to your dashboard…</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="animate-fade-up border-neutral-200 shadow-sm">
            <CardHeader className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <Badge variant="secondary">Step {step} of 2</Badge>
                <span className="text-xs text-muted-foreground">
                  {step === 1 ? "Account type" : "Your details"}
                </span>
              </div>
              <CardTitle className="text-2xl tracking-tight">Set up your account</CardTitle>
              <CardDescription>
                {step === 1
                  ? "Choose how you'll use Clover, then verify your details."
                  : "We use these details to keep funds safe and identities verified."}
              </CardDescription>
            </CardHeader>

            <CardContent>
              {step === 1 ? (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {ROLE_OPTIONS.map(({ value, title, description, Icon }) => {
                      const selected = values.role === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            update("role", value);
                            setErrors((current) => ({ ...current, role: undefined }));
                          }}
                          className={cn(
                            "relative flex min-h-44 flex-col items-start gap-3 rounded-xl border p-5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                            selected
                              ? "border-foreground bg-secondary/60 ring-1 ring-foreground"
                              : "border-neutral-200 bg-background hover:border-neutral-400 hover:bg-secondary/30"
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-11 items-center justify-center rounded-lg transition-colors",
                              selected ? "bg-foreground text-background" : "bg-secondary text-foreground"
                            )}
                          >
                            <Icon className="size-5" />
                          </span>
                          <span className="text-base font-semibold">{title}</span>
                          <span className="text-sm leading-relaxed text-muted-foreground">
                            {description}
                          </span>
                          {selected ? (
                            <span className="absolute right-4 top-4 flex size-5 items-center justify-center rounded-full bg-foreground text-background">
                              <Check className="size-3" />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  {errors.role ? (
                    <p className="text-xs font-medium text-destructive" role="alert">{errors.role}</p>
                  ) : null}

                  <Button
                    type="button"
                    className="w-full"
                    size="lg"
                    disabled={!values.role}
                    onClick={() => setStep(2)}
                  >
                    Continue
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-7">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-secondary/30 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <ShieldCheck className="size-5 text-muted-foreground" />
                      <div>
                        <p className="text-xs text-muted-foreground">Account type</p>
                        <p className="text-sm font-medium">
                          {values.role === "farmer" ? "Farmer seeking investment" : "Investor seeking opportunities"}
                        </p>
                      </div>
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setStep(1)}>
                      Change
                    </Button>
                  </div>

                  {email ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Mail className="size-4" />
                      Signing up as <span className="font-medium text-foreground">{email}</span>
                    </p>
                  ) : null}

                  <fieldset className="space-y-4">
                    <legend className="text-sm font-semibold">Personal information</legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label="Full name" htmlFor="onboarding-full_name" error={errors.full_name} required className="sm:col-span-2">
                        <div className="relative">
                          <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("full_name")}
                            type="text"
                            autoComplete="name"
                            placeholder="Ada Okafor"
                            className="pl-9"
                          />
                        </div>
                      </FormField>

                      <FormField
                        label="Phone number"
                        htmlFor="onboarding-phone"
                        hint="Nigerian number, e.g. 08012345678"
                        error={errors.phone}
                        required
                      >
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("phone")}
                            type="tel"
                            inputMode="numeric"
                            autoComplete="tel"
                            placeholder="08012345678"
                            className="pl-9"
                          />
                        </div>
                      </FormField>

                      <FormField
                        label="Date of birth"
                        htmlFor="onboarding-date_of_birth"
                        hint="You must be at least 18 years old"
                        error={errors.date_of_birth}
                        required
                      >
                        <div className="relative">
                          <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("date_of_birth")}
                            type="date"
                            min={minDate}
                            max={maxDate}
                            className="pl-9"
                          />
                        </div>
                      </FormField>
                    </div>
                  </fieldset>

                  <fieldset className="space-y-4">
                    <legend className="text-sm font-semibold">Residential address</legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label="Address" htmlFor="onboarding-address" error={errors.address} required className="sm:col-span-2">
                        <div className="relative">
                          <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("address")}
                            type="text"
                            autoComplete="street-address"
                            placeholder="12 Adeola Odeku Street"
                            className="pl-9"
                          />
                        </div>
                      </FormField>

                      <FormField label="City" htmlFor="onboarding-city" error={errors.city} required>
                        <Input {...inputProps("city")} type="text" autoComplete="address-level2" placeholder="Lagos" />
                      </FormField>

                      <FormField label="State" htmlFor="onboarding-state" error={errors.state} required>
                        <Select {...selectProps("state")} placeholder="Select your state">
                          {NIGERIAN_STATES.map((state) => (
                            <option key={state} value={state}>{state}</option>
                          ))}
                        </Select>
                      </FormField>
                    </div>
                  </fieldset>

                  <fieldset className="space-y-4">
                    <legend className="text-sm font-semibold">Identity &amp; bank details</legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label="ID type" htmlFor="onboarding-id_type" error={errors.id_type} required>
                        <Select {...selectProps("id_type")} placeholder="Select an ID type">
                          {ID_TYPES.map((item) => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                          ))}
                        </Select>
                      </FormField>

                      <FormField label="ID number" htmlFor="onboarding-id_number" error={errors.id_number} required>
                        <div className="relative">
                          <Hash className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("id_number")}
                            type="text"
                            placeholder="Your ID number"
                            maxLength={30}
                            className="pl-9"
                          />
                        </div>
                      </FormField>

                      <FormField label="Bank name" htmlFor="onboarding-bank_name" error={errors.bank_name} required>
                        <Select {...selectProps("bank_name")} placeholder="Select your bank">
                          {NIGERIAN_BANKS.map((bank) => (
                            <option key={bank} value={bank}>{bank}</option>
                          ))}
                        </Select>
                      </FormField>

                      <FormField
                        label="Account number"
                        htmlFor="onboarding-bank_account_number"
                        hint="10 digits"
                        error={errors.bank_account_number}
                        required
                      >
                        <div className="relative">
                          <CreditCard className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("bank_account_number")}
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            placeholder="0123456789"
                            maxLength={10}
                            className="pl-9"
                          />
                        </div>
                      </FormField>

                      <FormField label="Account name" htmlFor="onboarding-bank_account_name" error={errors.bank_account_name} required className="sm:col-span-2">
                        <div className="relative">
                          <Landmark className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("bank_account_name")}
                            type="text"
                            autoComplete="off"
                            placeholder="Name exactly as it appears on your account"
                            className="pl-9"
                          />
                        </div>
                      </FormField>
                    </div>
                  </fieldset>

                  <div className="flex flex-col gap-3 sm:flex-row-reverse">
                    <Button type="submit" className="w-full sm:flex-1" size="lg" disabled={loading}>
                      {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                      Complete setup
                      {!loading ? <ArrowRight className="size-4" /> : null}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full sm:w-auto"
                      size="lg"
                      onClick={() => setStep(1)}
                      disabled={loading}
                    >
                      <ArrowLeft className="size-4" />
                      Back
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
