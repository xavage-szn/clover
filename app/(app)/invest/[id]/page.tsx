import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Opportunities live on one page: the real listing. Old demo links land there. */
export default function InvestDetailRedirect({ params }: { params: { id: string } }) {
  redirect(`/listings/${params.id}`);
}
