import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DepositForm } from "./deposit-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Add money",
  description: "Add funds to your Clover balance with Paystack.",
};

export default function DepositPage() {
  return (
    <div className="mx-auto w-full max-w-xl pb-8">
      <Link
        href="/portfolio"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to portfolio
      </Link>

      <header className="mt-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Add money</p>
        <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          Fund your balance
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Deposits go straight to your available balance, ready to invest in opportunities.
        </p>
      </header>

      <div className="mt-10">
        <DepositForm />
      </div>
    </div>
  );
}
