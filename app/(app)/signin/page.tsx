import type { Metadata } from "next";
import { MobileSignIn } from "./mobile-signin";

export const metadata: Metadata = {
  title: "Sign in | Clover",
  description: "Sign in to your Clover account to grow your farm or fund opportunity.",
};

export default function SignInPage() {
  return <MobileSignIn />;
}
