import type { Metadata } from "next";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Create your account | Clover",
  description: "Join Clover as a farmer seeking investment or an investor seeking opportunities.",
};

export default function SignUpPage() {
  return <SignUpForm />;
}
