/**
 * Stores the demo opportunities in the database so they can really be invested in.
 *
 * Creates a demo farmer account for each opportunity. These are the bot farmers: they sign in with a
 * password only the server can derive, and the server uses it to answer offers on their behalf
 * and one active listing per opportunity: the 6 on the Invest page and the 40 on Explore.
 * Safe to run more than once: existing accounts and listings are left alone.
 *
 * Run with: bun supabase/seed-opportunities.ts
 */
import { createClient } from "@supabase/supabase-js";

import { botPassword } from "../lib/bot-negotiation";

import { DEMO_LISTINGS } from "../lib/mock/explore-listings";
import { MOCK_OPPORTUNITIES } from "../lib/mock/opportunities";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");

const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

type Row = {
  id: string;
  farmerKey: string;
  farmerName: string;
  city: string;
  state: string;
  title: string;
  description: string;
  category: string;
  location: string;
  funding_model: "equity" | "fixed_gain" | "shares";
  amount_requested: number;
  amount_raised: number;
  equity_offered: number | null;
  fixed_gain_rate: number | null;
  duration_months: number;
  image_urls: string[];
};

const INVEST_FARMERS = ["Folake Ajibade", "Hassan Danladi", "Bisi Ogunleye", "Tolu Fashola", "Ene Ocheje", "Gloria Dachung"];

const rows: Row[] = [
  ...MOCK_OPPORTUNITIES.map((item, index): Row => {
    const state = item.location.split(",")[0].replace(" State", "");
    return {
      id: item.id,
      farmerKey: `invest-farmer-${index + 1}`,
      farmerName: INVEST_FARMERS[index] ?? `Demo Farmer ${index + 1}`,
      city: state,
      state,
      title: item.name,
      description: item.description,
      category: item.category,
      location: item.location,
      funding_model: "equity",
      amount_requested: item.target,
      amount_raised: item.raised,
      equity_offered: Number.parseFloat(item.ownership),
      fixed_gain_rate: null,
      duration_months: Number.parseInt(item.duration, 10) || 12,
      image_urls: item.image ? [item.image] : [],
    };
  }),
  ...DEMO_LISTINGS.map((listing, index): Row => ({
    id: listing.id,
    farmerKey: `explore-farmer-${index + 1}`,
    farmerName: listing.profiles?.full_name ?? `Demo Farmer ${index + 1}`,
    city: listing.profiles?.city ?? "",
    state: listing.profiles?.state ?? "",
    title: listing.title,
    description: listing.description,
    category: listing.category,
    location: listing.location ?? "Nigeria",
    funding_model: listing.funding_model,
    amount_requested: listing.amount_requested,
    amount_raised: listing.amount_raised,
    equity_offered: listing.equity_offered,
    fixed_gain_rate: listing.fixed_gain_rate,
    duration_months: listing.duration_months,
    image_urls: [],
  })),
];

async function ensureFarmer(row: Row): Promise<string> {
  const email = `${row.farmerKey}@demo.clover.app`;
  const existing = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing.data?.id) {
    // Bot farmers sign in with a password only the server can derive, so they can answer offers.
    const update = await admin.auth.admin.updateUserById(existing.data.id as string, { password: botPassword(email) });
    if (update.error) throw new Error(`Could not set the bot login for ${email}: ${update.error.message}`);
    return existing.data.id as string;
  }

  const created = await admin.auth.admin.createUser({
    email,
    password: botPassword(email),
    email_confirm: true,
    user_metadata: { role: "farmer", full_name: row.farmerName, city: row.city, state: row.state },
  });
  if (created.error || !created.data.user) {
    throw new Error(`Could not create ${email}: ${created.error?.message ?? "unknown error"}`);
  }
  return created.data.user.id;
}

let createdListings = 0;
let existingListings = 0;

for (const row of rows) {
  const farmerId = await ensureFarmer(row);
  const already = await admin.from("listings").select("id").eq("id", row.id).maybeSingle();
  if (already.data) {
    existingListings += 1;
    continue;
  }

  const { error } = await admin.from("listings").insert({
    id: row.id,
    farmer_id: farmerId,
    title: row.title,
    description: row.description,
    category: row.category,
    location: row.location,
    funding_model: row.funding_model,
    amount_requested: row.amount_requested,
    amount_raised: row.amount_raised,
    equity_offered: row.equity_offered,
    fixed_gain_rate: row.fixed_gain_rate,
    duration_months: row.duration_months,
    status: "active",
    image_urls: row.image_urls,
  });
  if (error) throw new Error(`Could not add "${row.title}": ${error.message}`);
  createdListings += 1;
}

console.log(`Demo opportunities: ${createdListings} added, ${existingListings} already there, ${rows.length} total.`);
