import type { Metadata } from "next";
import { SignInForm } from "./signin-form";

export const metadata: Metadata = {
  title: "Sign in | Clover",
  description: "Sign in to your Clover account to grow your farm or fund opportunity.",
};

export default function SignInPage() {
  return <SignInForm />;
}
