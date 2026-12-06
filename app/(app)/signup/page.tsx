import type { Metadata } from "next";
import { MobileSignupFlow } from "./mobile-signup-flow";

export const metadata: Metadata = {
  title: "Create your account | Clover",
  description: "Join Clover as a farmer seeking investment or an investor seeking opportunities.",
};

export default function SignUpPage() {
  return <MobileSignupFlow />;
}
