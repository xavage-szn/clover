import type { Metadata } from "next";
import { InvestExplorer } from "./invest-explorer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Invest",
  description: "Explore illustrative agro investment opportunities on Clover.",
};

export default function InvestPage() {
  return <InvestExplorer />;
}
