import type { Metadata } from "next";
import { WelcomeFlow } from "./welcome-flow";

export const metadata: Metadata = {
  title: "Welcome | Clover",
  description: "Your Clover account is ready. Let's grow together.",
};

export default function WelcomePage() {
  return <WelcomeFlow />;
}
