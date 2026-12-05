"use client";

import * as React from "react";
import Link from "next/link";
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
  Lock,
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
import {
  ID_TYPES,
  LISTING_CATEGORIES,
  NIGERIAN_BANKS,
  NIGERIAN_STATES,
} from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { signUpSchema } from "@/lib/validations";

type RoleChoice = "farmer" | "investor" | "";

type FormValues = {
  role: RoleChoice;
  full_name: string;
  email: string;
  phone: string;
  password: string;
  confirm_password: string;
  date_of_birth: string;
  address: string;
  city: string;
  state: string;
  id_type: string;
  id_number: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  farm_name: string;
  farm_size_hectares: string;
  primary_crop: string;
  preferred_sector: string;
  investment_budget: string;
};

type FieldErrors = Partial<Record<keyof FormValues, string>>;

const initialValues: FormValues = {
  role: "",
  full_name: "",
  email: "",
  phone: "",
  password: "",
  confirm_password: "",
  date_of_birth: "",
  address: "",
  city: "",
  state: "",
  id_type: "",
  id_number: "",
  bank_name: "",
  bank_account_number: "",
  bank_account_name: "",
  farm_name: "",
  farm_size_hectares: "",
  primary_crop: "",
  preferred_sector: "",
  investment_budget: "",
};

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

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

export function SignUpForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = React.useState<1 | 2>(1);
  const [values, setValues] = React.useState<FormValues>(initialValues);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [loading, setLoading] = React.useState(false);
  const [sentTo, setSentTo] = React.useState<string | null>(null);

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
      id: `signup-${field}`,
      value: values[field],
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => update(field, event.target.value),
      "aria-invalid": Boolean(errors[field]),
    };
  }

  function selectProps(field: keyof FormValues) {
    return {
      id: `signup-${field}`,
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

    const parsed = signUpSchema.safeParse(values);
    if (!parsed.success) {
      const fields = parsed.error.flatten().fieldErrors;
      setErrors({
        role: fields.role?.[0],
        full_name: fields.full_name?.[0],
        email: fields.email?.[0],
        phone: fields.phone?.[0],
        password: fields.password?.[0],
        confirm_password: fields.confirm_password?.[0],
        date_of_birth: fields.date_of_birth?.[0],
        address: fields.address?.[0],
        city: fields.city?.[0],
        state: fields.state?.[0],
        id_type: fields.id_type?.[0],
        id_number: fields.id_number?.[0],
        bank_name: fields.bank_name?.[0],
        bank_account_number: fields.bank_account_number?.[0],
        bank_account_name: fields.bank_account_name?.[0],
        farm_name: fields.farm_name?.[0],
        farm_size_hectares: fields.farm_size_hectares?.[0],
        primary_crop: fields.primary_crop?.[0],
        preferred_sector: fields.preferred_sector?.[0],
        investment_budget: fields.investment_budget?.[0],
      });
      toast({
        title: "Check the highlighted fields",
        description: "A few details need your attention before we can create your account.",
        variant: "error",
      });
      return;
    }

    setErrors({});
    setLoading(true);

    try {
      const data = parsed.data;
      const supabase = createClient();
      const { data: result, error } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: {
          data: {
            role: data.role,
            full_name: data.full_name,
            phone: data.phone,
            date_of_birth: data.date_of_birth,
            address: data.address,
            city: data.city,
            state: data.state,
            id_type: data.id_type,
            id_number: data.id_number,
            bank_name: data.bank_name,
            bank_account_number: data.bank_account_number,
            bank_account_name: data.bank_account_name,
            farm_name: data.farm_name,
            farm_size_hectares: data.farm_size_hectares,
            primary_crop: data.primary_crop,
            preferred_sector: data.preferred_sector,
            investment_budget: data.investment_budget,
          },
        },
      });

      if (error) {
        toast({ title: "We couldn't create your account", description: error.message, variant: "error" });
        return;
      }

      if (result.session) {
        toast({ title: "Welcome to Clover", description: "Your account is ready.", variant: "success" });
        router.push("/");
        router.refresh();
        return;
      }

      setSentTo(data.email);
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
          <p className="mt-1 text-sm text-muted-foreground">Grow together. Prosper together.</p>
        </div>

        {sentTo ? (
          <Card className="animate-scale-in border-neutral-200 shadow-sm">
            <CardHeader className="items-center space-y-1.5 text-center">
              <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-secondary">
                <CheckCircle2 className="size-6" />
              </div>
              <CardTitle className="text-2xl tracking-tight">Check your email</CardTitle>
              <CardDescription>
                We sent a confirmation link to your email address.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 text-center">
              <p className="text-sm text-muted-foreground">
                Open the link in the email sent to <span className="font-medium text-foreground">{sentTo}</span> to confirm your account and start using Clover.
              </p>
              <p className="text-xs text-muted-foreground">
                Didn&apos;t receive it? Check your spam folder or try signing up again.
              </p>
              <Button asChild variant="outline" className="w-full">
                <Link href="/signin">Back to sign in</Link>
              </Button>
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
              <CardTitle className="text-2xl tracking-tight">
                {step === 1 ? "How will you use Clover?" : "Create your account"}
              </CardTitle>
              <CardDescription>
                {step === 1
                  ? "Choose one to tailor your experience. You can't change this later."
                  : "Tell us a little about yourself so we can verify your identity."}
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

                  <p className="text-center text-sm text-muted-foreground">
                    Already have an account?{" "}
                    <Link href="/signin" className="font-medium text-foreground hover:underline">
                      Sign in
                    </Link>
                  </p>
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
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setStep(1)}
                    >
                      Change
                    </Button>
                  </div>

                  <fieldset className="space-y-4">
                    <legend className="text-sm font-semibold">Personal information</legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label="Full name" htmlFor="signup-full_name" error={errors.full_name} required>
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

                      <FormField label="Email address" htmlFor="signup-email" error={errors.email} required>
                        <div className="relative">
                          <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("email")}
                            type="email"
                            inputMode="email"
                            autoComplete="email"
                            placeholder="you@example.com"
                            className="pl-9"
                          />
                        </div>
                      </FormField>

                      <FormField
                        label="Phone number"
                        htmlFor="signup-phone"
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
                        htmlFor="signup-date_of_birth"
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

                      <FormField label="Password" htmlFor="signup-password" hint="At least 8 characters with a letter and a number" error={errors.password} required>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("password")}
                            type="password"
                            autoComplete="new-password"
                            placeholder="Create a password"
                            className="pl-9"
                          />
                        </div>
                      </FormField>

                      <FormField label="Confirm password" htmlFor="signup-confirm_password" error={errors.confirm_password} required>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            {...inputProps("confirm_password")}
                            type="password"
                            autoComplete="new-password"
                            placeholder="Repeat your password"
                            className="pl-9"
                          />
                        </div>
                      </FormField>
                    </div>
                  </fieldset>

                  <fieldset className="space-y-4">
                    <legend className="text-sm font-semibold">
                      {values.role === "farmer" ? "Your farm" : "Your investment preferences"}
                    </legend>
                    {values.role === "farmer" ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormField label="Farm name" htmlFor="signup-farm_name" error={errors.farm_name} required>
                          <Input
                            id="signup-farm_name"
                            type="text"
                            value={values.farm_name}
                            onChange={(event) => update("farm_name", event.target.value)}
                            placeholder="Green Fields Farm"
                            aria-invalid={Boolean(errors.farm_name)}
                          />
                        </FormField>
                        <FormField
                          label="Farm size (hectares)"
                          htmlFor="signup-farm_size_hectares"
                          hint="Enter a number"
                          error={errors.farm_size_hectares}
                          required
                        >
                          <Input
                            id="signup-farm_size_hectares"
                            type="number"
                            min="0.1"
                            step="0.1"
                            inputMode="decimal"
                            value={values.farm_size_hectares}
                            onChange={(event) => update("farm_size_hectares", event.target.value)}
                            placeholder="12.5"
                            aria-invalid={Boolean(errors.farm_size_hectares)}
                          />
                        </FormField>
                        <FormField
                          label="Main crop or activity"
                          htmlFor="signup-primary_crop"
                          error={errors.primary_crop}
                          required
                          className="sm:col-span-2"
                        >
                          <Select
                            id="signup-primary_crop"
                            value={values.primary_crop}
                            onChange={(event) => update("primary_crop", event.target.value)}
                            placeholder="Select an activity"
                            aria-invalid={Boolean(errors.primary_crop)}
                          >
                            {LISTING_CATEGORIES.map((category) => (
                              <option key={category} value={category}>{category}</option>
                            ))}
                          </Select>
                        </FormField>
                      </div>
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                          label="Preferred sector"
                          htmlFor="signup-preferred_sector"
                          error={errors.preferred_sector}
                          required
                        >
                          <Select
                            id="signup-preferred_sector"
                            value={values.preferred_sector}
                            onChange={(event) => update("preferred_sector", event.target.value)}
                            placeholder="Select a sector"
                            aria-invalid={Boolean(errors.preferred_sector)}
                          >
                            {LISTING_CATEGORIES.map((category) => (
                              <option key={category} value={category}>{category}</option>
                            ))}
                          </Select>
                        </FormField>
                        <FormField
                          label="Investment budget (₦)"
                          htmlFor="signup-investment_budget"
                          hint="Approximate amount you plan to invest"
                          error={errors.investment_budget}
                          required
                        >
                          <Input
                            id="signup-investment_budget"
                            type="number"
                            min="1000"
                            step="1000"
                            inputMode="numeric"
                            value={values.investment_budget}
                            onChange={(event) => update("investment_budget", event.target.value)}
                            placeholder="500000"
                            aria-invalid={Boolean(errors.investment_budget)}
                          />
                        </FormField>
                      </div>
                    )}
                  </fieldset>

                  <fieldset className="space-y-4">
                    <legend className="text-sm font-semibold">Residential address</legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label="Address" htmlFor="signup-address" error={errors.address} required className="sm:col-span-2">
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

                      <FormField label="City" htmlFor="signup-city" error={errors.city} required>
                        <Input {...inputProps("city")} type="text" autoComplete="address-level2" placeholder="Lagos" />
                      </FormField>

                      <FormField label="State" htmlFor="signup-state" error={errors.state} required>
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
                      <FormField label="ID type" htmlFor="signup-id_type" error={errors.id_type} required>
                        <Select {...selectProps("id_type")} placeholder="Select an ID type">
                          {ID_TYPES.map((item) => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                          ))}
                        </Select>
                      </FormField>

                      <FormField label="ID number" htmlFor="signup-id_number" error={errors.id_number} required>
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

                      <FormField label="Bank name" htmlFor="signup-bank_name" error={errors.bank_name} required>
                        <Select {...selectProps("bank_name")} placeholder="Select your bank">
                          {NIGERIAN_BANKS.map((bank) => (
                            <option key={bank} value={bank}>{bank}</option>
                          ))}
                        </Select>
                      </FormField>

                      <FormField
                        label="Account number"
                        htmlFor="signup-bank_account_number"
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

                      <FormField label="Account name" htmlFor="signup-bank_account_name" error={errors.bank_account_name} required className="sm:col-span-2">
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
                      Create account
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

                  <p className="text-center text-xs text-muted-foreground">
                    By creating an account you agree to Clover&apos;s verification and escrow terms.
                  </p>
                </form>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
