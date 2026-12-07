import { CloverLogo } from "@/components/mobile/clover-logo";
import { CloverStamp } from "@/components/contracts/clover-stamp";
import type { ContractModel } from "@/lib/contract-doc";

/** The contract as a page of paper. Used for the preview; the PDF draws the same content. */
export function ContractDocument({ model }: { model: ContractModel }) {
  return (
    <article className="mx-auto w-full max-w-[44rem] rounded-sm bg-white px-6 py-8 text-[13px] leading-relaxed text-neutral-800 shadow-[0_10px_40px_rgba(15,60,35,0.15)] ring-1 ring-black/5 sm:px-12 sm:py-12">
      <header className="flex items-start justify-between gap-4 border-b-2 border-emerald-700 pb-5">
        <CloverLogo height={34} />
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700">{model.kindLabel}</p>
          <p className="mt-1 font-mono text-xs text-neutral-500">{model.ref}</p>
        </div>
      </header>

      <h2 className="mt-8 text-center text-xl font-bold uppercase tracking-wide text-neutral-900">{model.title}</h2>
      <p className="mt-4 text-center text-neutral-600">{model.intro}</p>

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        {[model.partyA, model.partyB].map((party) => (
          <div key={party.role} className="rounded-md border border-neutral-200 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700">{party.role}</p>
            <p className="mt-1 text-base font-semibold text-neutral-900">{party.name}</p>
            <p className="mt-0.5 text-xs text-neutral-500">{party.detail}</p>
          </div>
        ))}
      </section>

      <section className="mt-8">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-neutral-500">Terms of the deal</h3>
        <dl className="mt-2 divide-y divide-neutral-200 border-y border-neutral-200">
          {model.terms.map((term) => (
            <div key={term.label} className="grid gap-1 py-2.5 sm:grid-cols-[11rem_1fr] sm:gap-4">
              <dt className="text-xs font-semibold text-neutral-500">{term.label}</dt>
              <dd className="font-medium text-neutral-900">{term.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-8 space-y-3">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-neutral-500">Conditions</h3>
        {model.clauses.map((clause) => (
          <div key={clause.heading}>
            <p className="font-semibold text-neutral-900">{clause.heading}</p>
            <p className="text-neutral-600">{clause.text}</p>
          </div>
        ))}
      </section>

      <section className="mt-10 grid gap-8 sm:grid-cols-2">
        {model.signatories.map((signatory) => (
          <div key={signatory.role}>
            <div className="relative flex h-24 items-end border-b border-neutral-400 pb-1">
              <p className="relative z-10 font-serif text-3xl italic text-neutral-800">{signatory.name}</p>
              <CloverStamp className="absolute -top-1 right-0 size-24 opacity-85 mix-blend-multiply" />
            </div>
            <p className="mt-1.5 text-xs font-semibold text-neutral-900">{signatory.name}</p>
            <p className="text-[11px] text-neutral-500">{signatory.role}</p>
            <p className="text-[11px] text-neutral-400">Signed {model.dateText}</p>
          </div>
        ))}
      </section>

      <footer className="mt-10 border-t border-neutral-200 pt-3 text-center text-[10px] text-neutral-400">
        Issued by Clover on its test platform. Reference {model.ref}.
      </footer>
    </article>
  );
}
