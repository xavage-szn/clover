import { NextResponse } from "next/server";
import { buildContractPdf } from "@/lib/contract-pdf";
import { loadContract } from "@/lib/contract-data";
import { getSessionUser } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Downloads a contract as a PDF. Only the people named in it (and admins) can open it. */
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to download this contract." }, { status: 401 });

  const found = await loadContract(params.id);
  if (!found) return NextResponse.json({ error: "Contract not found." }, { status: 404 });

  const bytes = await buildContractPdf(found.model);
  const inline = new URL(request.url).searchParams.get("inline") === "1";
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${found.contract.ref}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
