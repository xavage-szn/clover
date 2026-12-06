import type { Metadata } from "next";
import { WishlistView } from "./wishlist-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wishlist",
  description: "Demo opportunities you have saved on Clover.",
};

export default function WishlistPage() {
  return <WishlistView />;
}
