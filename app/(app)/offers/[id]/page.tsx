import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Negotiation now happens in the messenger. Old links and notifications land there. */
export default function OfferDetailRedirect({ params }: { params: { id: string } }) {
  redirect(`/messages/${params.id}`);
}
