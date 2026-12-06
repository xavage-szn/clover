"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BriefcaseBusiness,
  Building2,
  Check,
  FileText,
  Hash,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  TrendingUp,
  UploadCloud,
  User,
} from "lucide-react";
import { CloverLogo } from "@/components/mobile/clover-logo";
import { PillInput, PillSelect } from "@/components/mobile/pill-input";
import { PrimaryButton } from "@/components/mobile/primary-button";
import { LISTING_CATEGORIES } from "@/lib/constants";

type Values = {
  businessName: string;
  registrationNumber: string;
  category: string;
  businessAddress: string;
  description: string;
  founderName: string;
  founderEmail: string;
  founderPhone: string;
  ownership: string;
  fundingRequired: string;
};

type FieldErrors = Partial<Record<keyof Values, string>>;

const initialValues: Values = {
  businessName: "",
  registrationNumber: "",
  category: "",
  businessAddress: "",
  description: "",
  founderName: "",
  founderEmail: "",
  founderPhone: "",
  ownership: "",
  fundingRequired: "",
};

const OWNERSHIP_STRUCTURES = [
  "Sole proprietorship",
  "Partnership",
  "Limited liability company",
  "Cooperative",
  "Other",
];

export function BusinessOnboardingForm({ role }: { role?: string }) {
  const router = useRouter();
  const [values, setValues] = React.useState<Values>(initialValues);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [documentFile, setDocumentFile] = React.useState<File | null>(null);
  const [submitted, setSubmitted] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  function update(field: keyof Values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (values.businessName.trim().length < 2) next.businessName = "Enter your registered business name";
    if (values.registrationNumber.trim().length < 3) next.registrationNumber = "Enter your registration number";
    if (!values.category) next.category = "Select a business category";
    if (values.businessAddress.trim().length < 5) next.businessAddress = "Enter your business address";
    if (values.description.trim().length < 10) next.description = "Tell us a little about your business";
    if (values.founderName.trim().length < 2) next.founderName = "Enter the founder's full name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.founderEmail.trim())) {
      next.founderEmail = "Enter a valid email address";
    }
    if (values.founderPhone.replace(/\D/g, "").length < 7) next.founderPhone = "Enter a valid phone number";
    if (!values.ownership) next.ownership = "Select an ownership structure";
    const amount = Number(values.fundingRequired);
    if (!values.fundingRequired || !Number.isFinite(amount) || amount < 1000) {
      next.fundingRequired = "Enter a funding requirement of at least ₦1,000";
    }
    return next;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    // UI-only for now: no API call is made yet.
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <main className="fixed inset-0 z-50 overflow-y-auto bg-transparent">
        <div className="mx-auto flex min-h-full w-full max-w-[430px] flex-col items-center px-6 pb-16 pt-10 text-center sm:px-8">
          <CloverLogo height={40} />
          <div className="animate-welcome mt-20 flex size-24 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Check className="size-12" strokeWidth={2.5} />
          </div>
          <h1 className="animate-fade-up mt-8 text-[28px] font-bold tracking-tight text-slate-900">
            Details submitted
          </h1>
          <p className="animate-fade-up mt-3 max-w-xs text-[13px] leading-relaxed text-slate-500">
            Thanks, {values.founderName.trim().split(" ")[0]}. We&apos;ll review your business details and be in
            touch shortly.
          </p>
          <div className="animate-fade-up mt-10 w-full">
            <PrimaryButton type="button" onClick={() => router.push("/signup")}>
              Back to sign up
            </PrimaryButton>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="fixed inset-0 z-50 overflow-y-auto bg-transparent">
      <div className="mx-auto flex min-h-full w-full max-w-[430px] flex-col px-6 pb-16 pt-7 sm:px-8">
        <header className="relative flex items-center justify-center">
          <button
            type="button"
            onClick={() => router.push("/signup")}
            aria-label="Back to sign up"
            className="absolute left-0 flex size-10 items-center justify-center rounded-full bg-white/80 text-slate-700 shadow-[0_4px_16px_rgba(16,80,48,0.08)] backdrop-blur transition hover:bg-white"
          >
            <ArrowLeft className="size-5" />
          </button>
          <CloverLogo height={40} />
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex flex-1 flex-col">
          <div className="animate-stage pt-9">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-slate-900 sm:text-[32px]">
              Tell us about your business
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
              {role === "farmer"
                ? "Add your business details so investors can find and fund you."
                : "Add your business details so we can tailor your Clover experience."}
            </p>

            <div className="mt-8 space-y-3.5">
              <PillInput
                icon={Building2}
                aria-label="Registered business name"
                placeholder="Registered business name"
                value={values.businessName}
                onChange={(event) => update("businessName", event.target.value)}
                error={errors.businessName}
              />
              <PillInput
                icon={Hash}
                aria-label="Registration number"
                placeholder="Registration number"
                value={values.registrationNumber}
                onChange={(event) => update("registrationNumber", event.target.value)}
                error={errors.registrationNumber}
              />

              <PillSelect
                icon={BriefcaseBusiness}
                aria-label="Business category"
                value={values.category}
                onChange={(event) => update("category", event.target.value)}
              >
                <option value="">Business category</option>
                {LISTING_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </PillSelect>
              {errors.category ? <p className="px-4 text-xs font-medium text-red-600">{errors.category}</p> : null}

              <PillInput
                icon={MapPin}
                aria-label="Business address"
                autoComplete="street-address"
                placeholder="Business address"
                value={values.businessAddress}
                onChange={(event) => update("businessAddress", event.target.value)}
                error={errors.businessAddress}
              />
              <PillInput
                icon={FileText}
                aria-label="Business description"
                placeholder="What does your business do?"
                value={values.description}
                onChange={(event) => update("description", event.target.value)}
                error={errors.description}
              />

              <div className="pt-4">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Founder information
                </p>
              </div>
              <PillInput
                icon={User}
                aria-label="Founder full name"
                autoComplete="name"
                placeholder="Founder full name"
                value={values.founderName}
                onChange={(event) => update("founderName", event.target.value)}
                error={errors.founderName}
              />
              <PillInput
                icon={Mail}
                aria-label="Founder email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="Founder email"
                value={values.founderEmail}
                onChange={(event) => update("founderEmail", event.target.value)}
                error={errors.founderEmail}
              />
              <PillInput
                icon={Phone}
                aria-label="Founder phone number"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="Founder phone number"
                value={values.founderPhone}
                onChange={(event) => update("founderPhone", event.target.value)}
                error={errors.founderPhone}
              />

              <PillSelect
                icon={ShieldCheck}
                aria-label="Ownership structure"
                value={values.ownership}
                onChange={(event) => update("ownership", event.target.value)}
              >
                <option value="">Ownership structure</option>
                {OWNERSHIP_STRUCTURES.map((structure) => (
                  <option key={structure} value={structure}>
                    {structure}
                  </option>
                ))}
              </PillSelect>
              {errors.ownership ? <p className="px-4 text-xs font-medium text-red-600">{errors.ownership}</p> : null}

              <PillInput
                icon={TrendingUp}
                aria-label="Funding requirement (naira)"
                type="number"
                min={1000}
                step={1000}
                inputMode="numeric"
                placeholder="Funding requirement (₦)"
                value={values.fundingRequired}
                onChange={(event) => update("fundingRequired", event.target.value)}
                error={errors.fundingRequired}
              />

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                aria-label="Choose a business document"
                onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)}
              />
              <div className="rounded-3xl border-2 border-dashed border-emerald-200 bg-white/60 px-5 py-6 text-center">
                <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <UploadCloud className="size-5" />
                </div>
                <p className="mt-3 text-[13px] font-semibold text-slate-800">
                  {documentFile ? documentFile.name : "Upload a business document"}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">Registration certificate or proof of address · optional</p>
                <div className="mt-4 flex justify-center">
                  <PrimaryButton
                    type="button"
                    variant="mint"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-10 w-auto px-5 text-[12px]"
                  >
                    Choose File
                  </PrimaryButton>
                </div>
              </div>
            </div>

            <div className="mt-9">
              <PrimaryButton type="submit">Submit business details</PrimaryButton>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
