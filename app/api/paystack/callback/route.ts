import { NextResponse } from "next/server";

import { settleDeposit } from "@/lib/deposits";
import { getSiteUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const siteUrl = getSiteUrl();
  const reference = new URL(request.url).searchParams.get("reference");

  if (!reference) {
    return NextResponse.redirect(`${siteUrl}/portfolio?deposit=failed`);
  }

  const result = await settleDeposit(reference);
  if (result.ok) {
    return NextResponse.redirect(`${siteUrl}/portfolio?deposit=success`);
  }

  console.error("Paystack callback failed:", reference, result.reason);
  // A payment Paystack has not confirmed yet is retried automatically when the portfolio opens.
  return NextResponse.redirect(
    `${siteUrl}/portfolio?deposit=failed&reason=${encodeURIComponent(result.reason.slice(0, 160))}`
  );
}
