import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** The wallet now lives in Portfolio. Old links and the Paystack return URL land here first. */
export default function WalletPage({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams ?? {})) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first) query.set(key, first);
  }
  const suffix = query.toString();
  redirect(suffix ? `/portfolio?${suffix}` : "/portfolio");
}
