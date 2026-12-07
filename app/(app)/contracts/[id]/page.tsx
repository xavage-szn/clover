import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { ContractDocument } from "@/components/contracts/contract-document";
import { Button } from "@/components/ui/button";
import { loadContract } from "@/lib/contract-data";
import { getSessionUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Contract" };

export default async function ContractPage({ params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) redirect(`/signin?next=/contracts/${params.id}`);
  const found = await loadContract(params.id);
  if (!found) notFound();

  return (
    // The bar stays where it is while the contract scrolls beneath it.
    <div className="mx-auto flex h-[calc(100dvh-12.5rem-env(safe-area-inset-top))] w-full max-w-3xl flex-col lg:h-[calc(100dvh-8rem)]">
      <div className="flex shrink-0 items-center justify-between gap-3 pb-3">
        <Link href="/contracts" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Contracts
        </Link>
        <Button asChild size="sm">
          <a href={`/api/contracts/${found.contract.id}/pdf`} download>
            <Download />
            Download PDF
          </a>
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-md bg-black/5 p-2 sm:p-5">
        <ContractDocument model={found.model} />
      </div>
    </div>
  );
}
