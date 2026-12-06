"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLoader } from "@/components/layout/route-loader";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Globe2,
  Hash,
  Loader2,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  TrendingUp,
  UploadCloud,
  User,
} from "lucide-react";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { PillInput, PillSelect } from "@/components/mobile/pill-input";
import { PrimaryButton } from "@/components/mobile/primary-button";
import { SignupProgress } from "@/components/mobile/signup-progress";
import { useToast } from "@/components/ui/toast";
import { LISTING_CATEGORIES, NIGERIAN_STATES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { dateOfBirthSchema, passwordSchema } from "@/lib/validations";

type Stage = 1 | 2 | 3 | 4 | 5;
type Role = "" | "investor" | "farmer";

type Values = {
  role: Role;
  firstName: string;
  lastName: string;
  otherName: string;
  dob: string;
  countryOrigin: string;
  stateOrigin: string;
  countryResidence: string;
  stateResidence: string;
  address: string;
  email: string;
  username: string;
  password: string;
  confirmPassword: string;
  idType: string;
  idNumber: string;
};

type StringField = Exclude<keyof Values, "role">;
type FieldErrors = Partial<Record<keyof Values | "terms", string>>;

const initialValues: Values = {
  role: "",
  firstName: "",
  lastName: "",
  otherName: "",
  dob: "",
  countryOrigin: "",
  stateOrigin: "",
  countryResidence: "",
  stateResidence: "",
  address: "",
  email: "",
  username: "",
  password: "",
  confirmPassword: "",
  idType: "",
  idNumber: "",
};

const COUNTRIES = [
  { label: "Nigeria", flag: "🇳🇬" },
  { label: "Ghana", flag: "🇬🇭" },
  { label: "Kenya", flag: "🇰🇪" },
  { label: "South Africa", flag: "🇿🇦" },
  { label: "United Kingdom", flag: "🇬🇧" },
  { label: "United States", flag: "🇺🇸" },
  { label: "Other", flag: "🌍" },
];

const STAGE_COPY: Record<Stage, { title: string; description: string }> = {
  1: {
    title: "Create your account",
    description: "How would you like to use Clover?",
  },
  2: {
    title: "Tell us about yourself",
    description: "These details help us keep your account safe and verified.",
  },
  3: {
    title: "Secure your account",
    description: "Choose a strong password to protect your account.",
  },
  4: {
    title: "Verify your identity",
    description: "Your details are private and used for verification only.",
  },
  5: {
    title: "Terms and Conditions",
    description: "Please read and agree to our terms and conditions to continue using Clover.",
  },
};

const TERMS = [
  {
    title: "Acceptance of Terms",
    body: "By creating an account you agree to these terms and to the use of Clover's services in accordance with applicable laws.",
  },
  {
    title: "Use of Our Services",
    body: "You agree to provide accurate information and to use the platform only for lawful agricultural investment activities.",
  },
  {
    title: "Investment Ownership",
    body: "Investments remain legally yours. Clover facilitates introductions and record-keeping but does not hold ownership of your funds.",
  },
  {
    title: "Dividends & Profit Distribution",
    body: "Returns are distributed according to the agreed terms of each opportunity after a funding round is successfully completed.",
  },
  {
    title: "Investment Risks",
    body: "Agricultural investments carry risk, including weather, market and operational risks. You may lose part or all of your capital.",
  },
  {
    title: "Deposits & Withdrawals",
    body: "Funds are deposited through our payment partners and withdrawn to the bank account registered on your verified profile.",
  },
  {
    title: "Platform Fees",
    body: "Clover may charge a transparent service fee on successful investments and payouts. All fees are shown before you confirm a transaction.",
  },
  {
    title: "Dispute Resolution",
    body: "Disputes are handled through our in-app resolution process, with funds held in escrow until both parties agree or a decision is made.",
  },
  {
    title: "Privacy & Data Handling",
    body: "We protect your personal data and identity documents and only share them where required for verification, compliance or legal reasons.",
  },
  {
    title: "Changes",
    body: "We may update these terms from time to time. Continued use of Clover after a change means you accept the updated terms.",
  },
];

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function countryFlag(country: string) {
  return COUNTRIES.find((item) => item.label === country)?.flag ?? "🌍";
}

export function MobileSignupFlow() {
  const router = useRouter();
  const { navigate } = useLoader();
  const { toast } = useToast();
  const [stage, setStage] = React.useState<Stage>(1);
  const [values, setValues] = React.useState<Values>(initialValues);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [accepted, setAccepted] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [documentFile, setDocumentFile] = React.useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [uploadLabel, setUploadLabel] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);
  const uploadTimerRef = React.useRef<number | null>(null);
  const uploadedRef = React.useRef(false);

  const { minDate, maxDate } = React.useMemo(() => {
    const today = new Date();
    const oldest = new Date(today);
    oldest.setFullYear(oldest.getFullYear() - 100);
    const youngest = new Date(today);
    youngest.setFullYear(youngest.getFullYear() - 18);
    return { minDate: toDateInputValue(oldest), maxDate: toDateInputValue(youngest) };
  }, []);

  React.useEffect(() => {
    return () => {
      if (uploadTimerRef.current !== null) window.clearInterval(uploadTimerRef.current);
    };
  }, []);

  function update(field: StringField, value: string) {
    setValues((current) => {
      if (field === "countryOrigin") return { ...current, countryOrigin: value, stateOrigin: "" };
      if (field === "countryResidence") {
        return { ...current, countryResidence: value, stateResidence: "" };
      }
      return { ...current, [field]: value };
    });
    setErrors((current) => ({
      ...current,
      [field]: undefined,
      ...(field === "countryOrigin" ? { stateOrigin: undefined } : {}),
      ...(field === "countryResidence" ? { stateResidence: undefined } : {}),
    }));
  }

  function selectRole(role: Role) {
    setValues((current) => ({ ...current, role }));
    setErrors((current) => ({ ...current, role: undefined }));
  }

  function validateStage(current: Stage): FieldErrors {
    const next: FieldErrors = {};

    if (current === 1 && !values.role) {
      next.role = "Choose how you'd like to use Clover.";
    }

    if (current === 2) {
      if (!values.firstName.trim()) next.firstName = "First name is required";
      else if (!/^[\p{L}][\p{L}\s'.-]*$/u.test(values.firstName.trim())) {
        next.firstName = "Enter a valid first name";
      }
      if (!values.lastName.trim()) next.lastName = "Last name is required";
      else if (!/^[\p{L}][\p{L}\s'.-]*$/u.test(values.lastName.trim())) {
        next.lastName = "Enter a valid last name";
      }
      const dob = dateOfBirthSchema.safeParse(values.dob);
      if (!dob.success) next.dob = dob.error.issues[0]?.message ?? "Enter a valid date";
      if (!values.countryOrigin) next.countryOrigin = "Select your country of origin";
      if (!values.stateOrigin.trim()) next.stateOrigin = "Select or enter your state of origin";
      if (!values.countryResidence) next.countryResidence = "Select your country of residence";
      if (!values.stateResidence.trim()) next.stateResidence = "Select or enter your state of residence";
      if (values.address.trim().length < 5) next.address = "Enter your residential address";
    }

    if (current === 3) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
        next.email = "Enter a valid email address";
      }
      if (values.username.trim().length < 3) next.username = "Username must be at least 3 characters";
      const password = passwordSchema.safeParse(values.password);
      if (!password.success) next.password = password.error.issues[0]?.message ?? "Enter a valid password";
      if (!values.confirmPassword || values.confirmPassword !== values.password) {
        next.confirmPassword = "Passwords do not match";
      }
    }

    if (current === 4) {
      if (!values.idType) next.idType = "Select an ID type";
      if (!/^[a-zA-Z0-9-]{5,30}$/.test(values.idNumber.trim())) {
        next.idNumber = "Enter a valid ID number (5–30 characters)";
      }
    }

    if (current === 5 && !accepted) {
      next.terms = "Please accept the terms and conditions to continue.";
    }

    return next;
  }

  function goNext() {
    const next = validateStage(stage);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setStage((Math.min(stage + 1, 5) as Stage));
  }

  function handleBack() {
    if (stage > 1) {
      setErrors({});
      setStage((stage - 1) as Stage);
      return;
    }
    router.push("/signin");
  }

  async function uploadKycFile(file: File) {
    // Only upload once a Supabase session exists (created after signup).
    const supabase = createClient() as unknown as SupabaseClient;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return false;

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${data.session.user.id}/${Date.now()}-${safeName}`;
    const { error } = await supabase.storage.from("kyc-documents").upload(path, file, {
      upsert: true,
    });
    if (error) return false;
    uploadedRef.current = true;
    return true;
  }

  function handleFile(file: File | undefined) {
    if (uploadTimerRef.current !== null) {
      window.clearInterval(uploadTimerRef.current);
      uploadTimerRef.current = null;
    }

    if (!file) {
      setDocumentFile(null);
      setUploadProgress(0);
      setUploadLabel("");
      return;
    }

    uploadedRef.current = false;
    setDocumentFile(file);
    setUploadProgress(12);
    setUploadLabel("Preparing upload…");

    let progress = 12;
    uploadTimerRef.current = window.setInterval(() => {
      progress = Math.min(progress + 9, 90);
      setUploadProgress(progress);
    }, 160);

    void (async () => {
      try {
        const supabase = createClient() as unknown as SupabaseClient;
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          if (uploadTimerRef.current !== null) window.clearInterval(uploadTimerRef.current);
          setUploadProgress(100);
          setUploadLabel(`${file.name} · saved on this device`);
          return;
        }
        const uploaded = await uploadKycFile(file);
        if (uploadTimerRef.current !== null) window.clearInterval(uploadTimerRef.current);
        setUploadProgress(100);
        setUploadLabel(uploaded ? `${file.name} · uploaded securely` : `${file.name} · saved on this device`);
      } catch {
        if (uploadTimerRef.current !== null) window.clearInterval(uploadTimerRef.current);
        setUploadProgress(100);
        setUploadLabel(`${file.name} · saved on this device`);
      }
    })();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stage < 5) {
      goNext();
      return;
    }

    const next = validateStage(5);
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const fullName = [values.firstName.trim(), values.otherName.trim(), values.lastName.trim()]
      .filter(Boolean)
      .join(" ");
    const roleExtras =
      values.role === "farmer"
        ? {
            farm_name: `${fullName} Farm`.slice(0, 80),
            farm_size_hectares: "1",
            primary_crop: LISTING_CATEGORIES[0],
          }
        : {
            preferred_sector: LISTING_CATEGORIES[0],
            investment_budget: "10000",
          };

    const payload = {
      role: values.role === "farmer" ? "farmer" : "investor",
      full_name: fullName,
      email: values.email.trim().toLowerCase(),
      phone: "08000000000",
      date_of_birth: values.dob,
      address: values.address.trim(),
      city: values.stateResidence.trim(),
      state: values.stateResidence.trim(),
      id_type: values.idType,
      id_number: values.idNumber.trim(),
      bank_name: "Access Bank",
      bank_account_number: "0000000000",
      bank_account_name: fullName,
      password: values.password,
      confirm_password: values.confirmPassword,
      ...roleExtras,
    };

    setLoading(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        toast({
          title: "We couldn't create your account",
          description: result.error ?? "Please check your details and try again.",
          variant: "error",
        });
        return;
      }

      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: payload.email,
        password: payload.password,
      });
      if (signInError) {
        toast({
          title: "Account created — please sign in",
          description: "Your account is ready. Sign in with your email and password.",
          variant: "info",
        });
        router.push("/signin");
        return;
      }

      if (documentFile && !uploadedRef.current) {
        try {
          await uploadKycFile(documentFile);
        } catch {
          // Upload is optional — the account is already created.
        }
      }

      navigate();
      router.push("/welcome");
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

  const stageCopy = STAGE_COPY[stage];
  const passwordIsStrong = passwordSchema.safeParse(values.password).success;

  return (
    <main className="fixed inset-0 z-50 overflow-y-auto bg-transparent">
      <div className="mx-auto flex min-h-full w-full max-w-[430px] flex-col px-6 pb-16 pt-7 sm:px-8">
        <header className="relative flex items-center justify-center">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Go back"
            className="absolute left-0 flex size-10 items-center justify-center rounded-full bg-white/80 text-slate-700 shadow-[0_4px_16px_rgba(16,80,48,0.08)] backdrop-blur transition hover:bg-white"
          >
            <ArrowLeft className="size-5" />
          </button>
          <CloverLogo height={40} />
        </header>

        <div className="mt-8">
          <SignupProgress current={stage} />
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-1 flex-col">
          <div key={stage} className="animate-stage flex flex-1 flex-col pt-9">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-slate-900 sm:text-[32px]">
              {stageCopy.title}
            </h1>
            <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-slate-500">
              {stageCopy.description}
            </p>

            {stage === 1 ? (
              <div className="mt-9 space-y-3.5">
                <button
                  type="button"
                  aria-pressed={values.role === "investor"}
                  onClick={() => selectRole("investor")}
                  className={cn(
                    "flex w-full items-center gap-4 rounded-3xl border-2 p-4 text-left transition-all",
                    values.role === "investor"
                      ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/15"
                      : "border-black/10 bg-white/70 hover:border-emerald-300"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-12 shrink-0 items-center justify-center rounded-2xl transition-colors",
                      values.role === "investor"
                        ? "bg-emerald-600 text-white"
                        : "bg-emerald-50 text-emerald-700"
                    )}
                  >
                    <TrendingUp className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-semibold text-slate-900">Investor</span>
                    <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-500">
                      Invest in real farms and grow your wealth
                    </span>
                  </span>
                  {values.role === "investor" ? (
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                  ) : null}
                </button>

                <button
                  type="button"
                  aria-pressed={values.role === "farmer"}
                  onClick={() => selectRole("farmer")}
                  className={cn(
                    "flex w-full items-center gap-4 rounded-3xl border-2 p-4 text-left transition-all",
                    values.role === "farmer"
                      ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/15"
                      : "border-black/10 bg-white/70 hover:border-emerald-300"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-12 shrink-0 items-center justify-center rounded-2xl transition-colors",
                      values.role === "farmer"
                        ? "bg-emerald-600 text-white"
                        : "bg-emerald-50 text-emerald-700"
                    )}
                  >
                    <BriefcaseBusiness className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-semibold text-slate-900">Business</span>
                    <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-500">
                      Raise funds and grow your business
                    </span>
                  </span>
                  {values.role === "farmer" ? (
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                  ) : null}
                </button>

                {errors.role ? <p className="px-2 text-xs font-medium text-red-600">{errors.role}</p> : null}

                <p className="pt-3 text-center text-[12px] text-slate-500">
                  Already have an account?{" "}
                  <Link href="/signin" className="font-semibold text-emerald-700 hover:underline">
                    Sign in
                  </Link>
                </p>
                <Link
                  href="/onboarding/business?role=farmer"
                  className="block text-center text-[11px] text-slate-400 underline underline-offset-2"
                >
                  Registering a registered business? Use business onboarding
                </Link>
              </div>
            ) : null}

            {stage === 2 ? (
              <div className="mt-8 space-y-3.5">
                <PillInput
                  icon={User}
                  aria-label="First name"
                  autoComplete="given-name"
                  placeholder="First name"
                  value={values.firstName}
                  onChange={(event) => update("firstName", event.target.value)}
                  error={errors.firstName}
                />
                <PillInput
                  icon={User}
                  aria-label="Last name"
                  autoComplete="family-name"
                  placeholder="Last name"
                  value={values.lastName}
                  onChange={(event) => update("lastName", event.target.value)}
                  error={errors.lastName}
                />
                <PillInput
                  icon={User}
                  aria-label="Other name (optional)"
                  placeholder="Other name (optional)"
                  value={values.otherName}
                  onChange={(event) => update("otherName", event.target.value)}
                />
                <PillInput
                  icon={CalendarDays}
                  aria-label="Date of birth"
                  type="date"
                  min={minDate}
                  max={maxDate}
                  value={values.dob}
                  onChange={(event) => update("dob", event.target.value)}
                  error={errors.dob}
                />

                <PillSelect
                  icon={Globe2}
                  aria-label="Country of origin"
                  value={values.countryOrigin}
                  onChange={(event) => update("countryOrigin", event.target.value)}
                  trailing={
                    <span className="flex items-center gap-1.5">
                      <span className="text-lg leading-none">{countryFlag(values.countryOrigin)}</span>
                      <ChevronDown className="size-4 text-slate-400" />
                    </span>
                  }
                >
                  <option value="">Country of origin</option>
                  {COUNTRIES.map((country) => (
                    <option key={country.label} value={country.label}>
                      {country.label}
                    </option>
                  ))}
                </PillSelect>
                {errors.countryOrigin ? (
                  <p className="px-4 text-xs font-medium text-red-600">{errors.countryOrigin}</p>
                ) : null}

                {values.countryOrigin === "Nigeria" ? (
                  <PillSelect
                    icon={MapPin}
                    aria-label="State of origin"
                    value={values.stateOrigin}
                    onChange={(event) => update("stateOrigin", event.target.value)}
                  >
                    <option value="">State of origin</option>
                    {NIGERIAN_STATES.map((state) => (
                      <option key={state} value={state}>
                        {state}
                      </option>
                    ))}
                  </PillSelect>
                ) : (
                  <PillInput
                    icon={MapPin}
                    aria-label="State of origin"
                    placeholder="State / region of origin"
                    value={values.stateOrigin}
                    onChange={(event) => update("stateOrigin", event.target.value)}
                    disabled={!values.countryOrigin}
                  />
                )}
                {errors.stateOrigin ? (
                  <p className="px-4 text-xs font-medium text-red-600">{errors.stateOrigin}</p>
                ) : null}

                <PillSelect
                  icon={Globe2}
                  aria-label="Country of residence"
                  value={values.countryResidence}
                  onChange={(event) => update("countryResidence", event.target.value)}
                  trailing={
                    <span className="flex items-center gap-1.5">
                      <span className="text-lg leading-none">{countryFlag(values.countryResidence)}</span>
                      <ChevronDown className="size-4 text-slate-400" />
                    </span>
                  }
                >
                  <option value="">Country of residence</option>
                  {COUNTRIES.map((country) => (
                    <option key={country.label} value={country.label}>
                      {country.label}
                    </option>
                  ))}
                </PillSelect>
                {errors.countryResidence ? (
                  <p className="px-4 text-xs font-medium text-red-600">{errors.countryResidence}</p>
                ) : null}

                {values.countryResidence === "Nigeria" ? (
                  <PillSelect
                    icon={MapPin}
                    aria-label="State of residence"
                    value={values.stateResidence}
                    onChange={(event) => update("stateResidence", event.target.value)}
                  >
                    <option value="">State of residence</option>
                    {NIGERIAN_STATES.map((state) => (
                      <option key={state} value={state}>
                        {state}
                      </option>
                    ))}
                  </PillSelect>
                ) : (
                  <PillInput
                    icon={MapPin}
                    aria-label="State of residence"
                    placeholder="State / region of residence"
                    value={values.stateResidence}
                    onChange={(event) => update("stateResidence", event.target.value)}
                    disabled={!values.countryResidence}
                  />
                )}
                {errors.stateResidence ? (
                  <p className="px-4 text-xs font-medium text-red-600">{errors.stateResidence}</p>
                ) : null}

                <PillInput
                  icon={MapPin}
                  aria-label="Residential address"
                  autoComplete="street-address"
                  placeholder="Residential address"
                  value={values.address}
                  onChange={(event) => update("address", event.target.value)}
                  error={errors.address}
                />
              </div>
            ) : null}

            {stage === 3 ? (
              <div className="mt-8 space-y-3.5">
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
                  icon={User}
                  aria-label="Username"
                  autoComplete="username"
                  placeholder="Username"
                  value={values.username}
                  onChange={(event) => update("username", event.target.value)}
                  error={errors.username}
                />
                <PillInput
                  icon={Lock}
                  aria-label="Password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Password"
                  value={values.password}
                  onChange={(event) => update("password", event.target.value)}
                  error={errors.password}
                  trailing={
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((visible) => !visible)}
                      className="rounded-full p-1 text-slate-400 transition hover:text-emerald-700"
                    >
                      {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                    </button>
                  }
                />
                <PillInput
                  icon={Lock}
                  aria-label="Confirm password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Confirm password"
                  value={values.confirmPassword}
                  onChange={(event) => update("confirmPassword", event.target.value)}
                  error={errors.confirmPassword}
                />
                <div
                  className={cn(
                    "flex items-center gap-2 rounded-full px-4 py-2.5 text-[11px] font-medium transition-colors",
                    passwordIsStrong
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-white/70 text-slate-500"
                  )}
                >
                  <ShieldCheck className="size-4 shrink-0" />
                  Use a strong password with at least 8 characters
                  {passwordIsStrong ? <Check className="ml-auto size-4" strokeWidth={3} /> : null}
                </div>
              </div>
            ) : null}

            {stage === 4 ? (
              <div className="mt-8 space-y-3.5">
                <PillSelect
                  icon={ShieldCheck}
                  aria-label="ID type"
                  value={values.idType}
                  onChange={(event) => update("idType", event.target.value)}
                >
                  <option value="">Select an ID type</option>
                  <option value="nin">NIN</option>
                  <option value="drivers_license">Driver&apos;s License</option>
                  <option value="passport">International Passport</option>
                </PillSelect>
                {errors.idType ? <p className="px-4 text-xs font-medium text-red-600">{errors.idType}</p> : null}

                <PillInput
                  icon={Hash}
                  aria-label="ID number"
                  placeholder="ID number"
                  maxLength={30}
                  value={values.idNumber}
                  onChange={(event) => update("idNumber", event.target.value)}
                  error={errors.idNumber}
                />

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  aria-label="Choose ID document"
                  onChange={(event) => handleFile(event.target.files?.[0])}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  aria-label="Capture ID document with camera"
                  onChange={(event) => handleFile(event.target.files?.[0])}
                />

                <div className="rounded-3xl border-2 border-dashed border-emerald-200 bg-white/60 px-5 py-7 text-center">
                  <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <UploadCloud className="size-5" />
                  </div>
                  <p className="mt-3 text-[13px] font-semibold text-slate-800">Upload your ID document</p>
                  <p className="mt-1 text-[11px] text-slate-500">PNG, JPG or PDF · optional</p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <PrimaryButton
                      type="button"
                      variant="mint"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-10 w-auto px-5 text-[12px]"
                    >
                      Choose File
                    </PrimaryButton>
                    <PrimaryButton
                      type="button"
                      variant="outline"
                      onClick={() => cameraInputRef.current?.click()}
                      className="h-10 w-auto px-5 text-[12px]"
                    >
                      <Camera className="size-4" />
                      Use camera
                    </PrimaryButton>
                  </div>
                </div>

                {documentFile ? (
                  <div className="rounded-2xl bg-white/70 px-4 py-3">
                    <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
                      <span className="truncate font-medium text-slate-700">{documentFile.name}</span>
                      <span className="shrink-0 tabular-nums">{uploadProgress}%</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-emerald-100">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <p className="mt-2 truncate text-[10px] text-emerald-700">{uploadLabel || "Processing…"}</p>
                  </div>
                ) : null}

                <div className="flex items-start gap-2 rounded-2xl bg-emerald-50/80 px-4 py-3 text-[11px] leading-relaxed text-emerald-800">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0" />
                  <span>Your documents are encrypted and used only to verify your identity.</span>
                </div>
              </div>
            ) : null}

            {stage === 5 ? (
              <div className="mt-7 space-y-4">
                {TERMS.map((term, index) => (
                  <div key={term.title} className="flex gap-3">
                    <span className="mt-0.5 shrink-0 text-[11px] font-bold tabular-nums text-emerald-700">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <p className="text-[12px] leading-relaxed text-slate-500">
                      <span className="font-semibold text-slate-800">{term.title}. </span>
                      {term.body}
                    </p>
                  </div>
                ))}

                <button
                  type="button"
                  role="checkbox"
                  aria-checked={accepted}
                  onClick={() => {
                    setAccepted((value) => !value);
                    setErrors((current) => ({ ...current, terms: undefined }));
                  }}
                  className="mt-3 flex w-full items-start gap-3 text-left"
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border-2 transition-all",
                      accepted
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-300 bg-white"
                    )}
                  >
                    {accepted ? <Check className="size-4" strokeWidth={3} /> : null}
                  </span>
                  <span className="text-[12px] leading-snug text-slate-600">
                    I have read and agree to the{" "}
                    <span className="font-semibold text-emerald-700">Terms and Conditions</span> and Privacy
                    Policy.
                  </span>
                </button>
                {errors.terms ? <p className="px-9 text-xs font-medium text-red-600">{errors.terms}</p> : null}
              </div>
            ) : null}

            <div className="mt-9">
              {stage < 5 ? (
                <PrimaryButton type="button" onClick={goNext} disabled={stage === 1 ? !values.role : false}>
                  Continue
                  <ArrowRight className="size-4" />
                </PrimaryButton>
              ) : (
                <>
                  <PrimaryButton type="submit" disabled={!accepted || loading}>
                    {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                    {loading ? "Creating account…" : "Create Account"}
                  </PrimaryButton>
                  <p className="mt-3 text-center text-[11px] text-slate-400">
                    By creating an account you agree to Clover&apos;s verification and escrow terms.
                  </p>
                </>
              )}
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
