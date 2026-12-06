/**
 * Clover demo seed.
 *
 * Creates four verified demo users (two farmers, two investors), twelve active
 * opportunities, sample investments, offers, disputes and deposits so the whole
 * app can be exercised immediately after applying the migrations.
 *
 * Run with: npm run seed
 *
 * The script is idempotent: existing auth users, listings, investments, offers,
 * disputes and transactions are reused instead of duplicated.
 */

// Retired: demo data is no longer seeded. The simulation bots create every farmer, investor, opportunity,
// investment, vote and payout, so the numbers you see are the numbers the platform produced.
console.log("The demo seed is retired. Start the app: the bots create all data on their own.");
process.exit(0);

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, "..");

// ─────────────────────────────────────────────────────────────────────────────
// Environment (no extra packages)
// ─────────────────────────────────────────────────────────────────────────────

function readEnvFile(path) {
  const values = {};
  if (!existsSync(path)) return values;

  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const separator = line.indexOf("=");
    if (separator === -1) continue;

    const key = line.slice(0, separator).trim().replace(/^export\s+/, "");
    let value = line.slice(separator + 1).trim();

    // Strip matching surrounding quotes (single or double).
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key) values[key] = value;
  }
  return values;
}

function getEnv() {
  const fileValues = readEnvFile(resolve(projectRoot, ".env.local"));
  const read = (key) => fileValues[key] || process.env[key] || "";
  return {
    supabaseUrl: read("NEXT_PUBLIC_SUPABASE_URL"),
    serviceRoleKey: read("SUPABASE_SERVICE_ROLE_KEY"),
  };
}

function requireEnv({ supabaseUrl, serviceRoleKey }) {
  const missing = [];
  if (!supabaseUrl) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!serviceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}. ` +
        "Add them to .env.local or export them before running npm run seed."
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Small helpers
// ─────────────────────────────────────────────────────────────────────────────

function check(error, context) {
  if (error) throw new Error(`${context}: ${error.message}`);
}

const counts = {
  users: 0,
  profiles: 0,
  wallets: 0,
  listings: 0,
  investments: 0,
  offers: 0,
  offerMessages: 0,
  disputes: 0,
  deposits: 0,
};

const nowIso = () => new Date().toISOString();
const pairKey = (a, b) => `${a}:${b}`;

// ─────────────────────────────────────────────────────────────────────────────
// Demo data
// ─────────────────────────────────────────────────────────────────────────────

const DEMO_USERS = [
  {
    key: "farmer1",
    email: "farmer1@clover.test",
    password: "Farmer123!",
    label: "Ada Okafor (Green Fields Farm)",
    metadata: {
      role: "farmer",
      full_name: "Ada Okafor",
      phone: "+234 803 123 4567",
      date_of_birth: "1990-04-12",
      address: "14 Ahmadu Bello Way",
      city: "Kaduna",
      state: "Kaduna",
      id_type: "nin",
      id_number: "12345678901",
      bank_name: "Access Bank",
      bank_account_number: "0123456789",
      bank_account_name: "Ada Okafor",
      farm_name: "Green Fields Farm",
      farm_size_hectares: 12.5,
      primary_crop: "Crop Farming",
    },
  },
  {
    key: "farmer2",
    email: "farmer2@clover.test",
    password: "Farmer123!",
    label: "Musa Bello (Riverbank Agro Farm)",
    metadata: {
      role: "farmer",
      full_name: "Musa Bello",
      phone: "+234 806 234 5678",
      date_of_birth: "1986-09-23",
      address: "8 Port Harcourt Road",
      city: "Port Harcourt",
      state: "Rivers",
      id_type: "national_id",
      id_number: "22345678902",
      bank_name: "Zenith Bank",
      bank_account_number: "0234567890",
      bank_account_name: "Musa Bello",
      farm_name: "Riverbank Agro Farm",
      farm_size_hectares: 18,
      primary_crop: "Aquaculture",
    },
  },
  {
    key: "investor1",
    email: "investor1@clover.test",
    password: "Investor123!",
    label: "Tunde Adeyemi",
    metadata: {
      role: "investor",
      full_name: "Tunde Adeyemi",
      phone: "+234 802 345 6789",
      date_of_birth: "1984-01-17",
      address: "25 Adeola Odeku Street",
      city: "Lagos",
      state: "Lagos",
      id_type: "drivers_license",
      id_number: "32345678903",
      bank_name: "Guaranty Trust Bank",
      bank_account_number: "0345678901",
      bank_account_name: "Tunde Adeyemi",
      preferred_sector: "Crop Farming",
      investment_budget: 2000000,
    },
  },
  {
    key: "investor2",
    email: "investor2@clover.test",
    password: "Investor123!",
    label: "Ngozi Eze",
    metadata: {
      role: "investor",
      full_name: "Ngozi Eze",
      phone: "+234 809 456 7890",
      date_of_birth: "1992-06-05",
      address: "3 Onitsha Road",
      city: "Enugu",
      state: "Enugu",
      id_type: "passport",
      id_number: "A42345678",
      bank_name: "United Bank for Africa",
      bank_account_number: "0456789012",
      bank_account_name: "Ngozi Eze",
      preferred_sector: "Agro Processing",
      investment_budget: 1200000,
    },
  },
];

// Categories are taken from lib/constants.ts (LISTING_CATEGORIES).
const LISTINGS = [
  {
    title: "Maize Farming Expansion in Kaduna",
    farmer: "farmer1",
    description:
      "Expand our maize hectarage from 8 to 14 hectares ahead of the 2026 planting season. " +
      "Funding covers certified hybrid seeds, fertiliser, labour and a small storage silo. " +
      "We already supply two local feed mills and have a signed offtake agreement for the harvest.",
    category: "Crop Farming",
    location: "Kaduna, Kaduna State",
    funding_model: "equity",
    amount_requested: 1500000,
    equity_offered: 25,
    fixed_gain_rate: null,
    duration_months: 9,
  },
  {
    title: "Poultry Layer Flock Expansion",
    farmer: "farmer1",
    description:
      "Add 1,500 point-of-lay layers to our existing flock and upgrade the feeding system. " +
      "The project increases daily egg output for our Abeokuta and Lagos retail customers. " +
      "Funds are used for birds, feed, vaccination and coop renovations.",
    category: "Poultry",
    location: "Abeokuta, Ogun State",
    funding_model: "fixed_gain",
    amount_requested: 800000,
    equity_offered: null,
    fixed_gain_rate: 12,
    duration_months: 12,
  },
  {
    title: "Cassava Processing Mill Upgrade",
    farmer: "farmer1",
    description:
      "Replace our aging cassava grater and install a new drying bed to double daily output. " +
      "We process cassava from 40 smallholder farmers in the cluster into high-quality garri " +
      "for wholesale buyers in Delta and Lagos. The upgrade should raise monthly revenue by 60%.",
    category: "Agro Processing",
    location: "Ughelli, Delta State",
    funding_model: "equity",
    amount_requested: 2400000,
    equity_offered: 30,
    fixed_gain_rate: null,
    duration_months: 18,
  },
  {
    title: "Tomato Greenhouse Horticulture Project",
    farmer: "farmer1",
    description:
      "Build two enclosed greenhouses for dry-season tomato and pepper production on the Plateau. " +
      "Drip irrigation and shade nets will cut water use and post-harvest losses. " +
      "Produce will be sold under a weekly contract with a Jos-based fresh food distributor.",
    category: "Horticulture",
    location: "Jos, Plateau State",
    funding_model: "fixed_gain",
    amount_requested: 650000,
    equity_offered: null,
    fixed_gain_rate: 10,
    duration_months: 6,
  },
  {
    title: "Beekeeping Hive Expansion in Osun",
    farmer: "farmer1",
    description:
      "Scale from 40 to 120 Langstroth hives and add a small honey extraction and bottling unit. " +
      "We supply raw honey to cosmetic makers in Ile-Ife and have demand for beeswax too. " +
      "Funding covers hives, protective gear, extraction equipment and training for two assistants.",
    category: "Apiculture",
    location: "Ile-Ife, Osun State",
    funding_model: "equity",
    amount_requested: 350000,
    equity_offered: 20,
    fixed_gain_rate: null,
    duration_months: 12,
  },
  {
    title: "Soybean Cultivation and Storage",
    farmer: "farmer1",
    description:
      "Plant 20 hectares of soybean with improved varieties and construct a raised storage barn. " +
      "Better storage lets us wait for favourable prices instead of selling at harvest. " +
      "The offtake agreement with a Kano feed compounder covers the entire expected yield.",
    category: "Crop Farming",
    location: "Makurdi, Benue State",
    funding_model: "fixed_gain",
    amount_requested: 1200000,
    equity_offered: null,
    fixed_gain_rate: 15,
    duration_months: 8,
  },
  {
    title: "Catfish Pond Expansion in Rivers",
    farmer: "farmer2",
    description:
      "Convert two fallow plots into six concrete catfish ponds with a solar-powered aeration system. " +
      "We currently sell 900 kg of catfish per month and aim to triple that within one production cycle. " +
      "Funding covers pond construction, fingerlings, feed and water testing equipment.",
    category: "Aquaculture",
    location: "Port Harcourt, Rivers State",
    funding_model: "equity",
    amount_requested: 1800000,
    equity_offered: 28,
    fixed_gain_rate: null,
    duration_months: 12,
  },
  {
    title: "Goat Farming and Fattening Programme",
    farmer: "farmer2",
    description:
      "Acquire 120 healthy goat kids and fatten them over two cycles using a formulated feed mix. " +
      "We sell to butchers and caterers within Kano and Jigawa. " +
      "The request covers animals, feed, a simple pen and veterinary care.",
    category: "Livestock",
    location: "Kano, Kano State",
    funding_model: "fixed_gain",
    amount_requested: 900000,
    equity_offered: null,
    fixed_gain_rate: 14,
    duration_months: 10,
  },
  {
    title: "Rice Mill Modernisation",
    farmer: "farmer2",
    description:
      "Upgrade our rice milling line with a modern destoner, polisher and packaging unit. " +
      "The mill serves 60 rice farmers in the Niger valley and currently loses 15% of output to breakage. " +
      "This investment should improve grain quality and open premium supermarket contracts.",
    category: "Agro Processing",
    location: "Minna, Niger State",
    funding_model: "equity",
    amount_requested: 2500000,
    equity_offered: 35,
    fixed_gain_rate: null,
    duration_months: 24,
  },
  {
    title: "Cocoa Plantation Revitalisation",
    farmer: "farmer2",
    description:
      "Rehabilitate 15 hectares of ageing cocoa trees with grafted seedlings, shade management " +
      "and a fermentation centre. Working with an existing cooperative buyer, we expect a " +
      "substantial rise in yield from the third harvest. Funds cover seedlings, labour and equipment.",
    category: "Crop Farming",
    location: "Akure, Ondo State",
    funding_model: "fixed_gain",
    amount_requested: 1100000,
    equity_offered: null,
    fixed_gain_rate: 11,
    duration_months: 18,
  },
  {
    title: "Tractor and Implement Sharing Service",
    farmer: "farmer2",
    description:
      "Purchase a 75hp tractor with plough, harrow and planter attachments to offer mechanised " +
      "land preparation to smallholder farmers around Zaria. Demand already exceeds our current " +
      "hired-equipment capacity. Funding covers the tractor, attachments and a service technician.",
    category: "Farm Equipment",
    location: "Zaria, Kaduna State",
    funding_model: "equity",
    amount_requested: 2000000,
    equity_offered: 22,
    fixed_gain_rate: null,
    duration_months: 24,
  },
  {
    title: "Vegetable Irrigation Scheme",
    farmer: "farmer2",
    description:
      "Install solar-pumped drip irrigation on four hectares of vegetable beds for year-round " +
      "production of spinach, peppers and cucumbers. The scheme removes dependence on rainfall " +
      "and supplies a steady weekly volume to the Ilorin wholesale market.",
    category: "Horticulture",
    location: "Ilorin, Kwara State",
    funding_model: "fixed_gain",
    amount_requested: 480000,
    equity_offered: null,
    fixed_gain_rate: 9,
    duration_months: 6,
  },
];

// Aggregated by (listing title, investor key).
const INVESTMENTS = [
  { title: "Maize Farming Expansion in Kaduna", investor: "investor1", amount: 250000 },
  { title: "Maize Farming Expansion in Kaduna", investor: "investor2", amount: 100000 },
  { title: "Poultry Layer Flock Expansion", investor: "investor1", amount: 200000 },
  { title: "Cassava Processing Mill Upgrade", investor: "investor2", amount: 280000 },
  { title: "Tomato Greenhouse Horticulture Project", investor: "investor1", amount: 650000 },
  { title: "Beekeeping Hive Expansion in Osun", investor: "investor2", amount: 350000 },
  { title: "Soybean Cultivation and Storage", investor: "investor1", amount: 150000 },
  { title: "Soybean Cultivation and Storage", investor: "investor2", amount: 70000 },
  { title: "Catfish Pond Expansion in Rivers", investor: "investor1", amount: 350000 },
  { title: "Goat Farming and Fattening Programme", investor: "investor2", amount: 150000 },
  { title: "Rice Mill Modernisation", investor: "investor1", amount: 150000 },
  { title: "Rice Mill Modernisation", investor: "investor2", amount: 80000 },
  { title: "Cocoa Plantation Revitalisation", investor: "investor1", amount: 100000 },
  { title: "Tractor and Implement Sharing Service", investor: "investor2", amount: 140000 },
  { title: "Vegetable Irrigation Scheme", investor: "investor1", amount: 100000 },
];

const OFFERS = [
  {
    title: "Maize Farming Expansion in Kaduna",
    investor: "investor1",
    amount: 300000,
    equity_offered: 25,
    fixed_gain_rate: null,
    duration_months: 9,
    status: "pending",
    updatedBy: "investor1",
    messages: [
      {
        sender: "investor1",
        body:
          "I like the offtake arrangement. Would you consider 25% equity for 300,000 with " +
          "a first harvest review in nine months? I can fund this week.",
        snapshot: { amount: 300000, equity_offered: 25, duration_months: 9, status: "pending" },
      },
    ],
  },
  {
    title: "Catfish Pond Expansion in Rivers",
    investor: "investor2",
    amount: 180000,
    equity_offered: 28,
    fixed_gain_rate: null,
    duration_months: 12,
    status: "countered",
    updatedBy: "farmer2",
    messages: [
      {
        sender: "investor2",
        body:
          "The pond expansion looks solid. I can start with 180,000 for 28% equity over 12 months.",
        snapshot: { amount: 180000, equity_offered: 28, duration_months: 12, status: "pending" },
      },
      {
        sender: "farmer2",
        body:
          "Thank you for the offer. Because of the cost of fingerlings and aeration, can we " +
          "adjust it to 200,000 for 30% equity over 12 months?",
        snapshot: { amount: 200000, equity_offered: 30, duration_months: 12, status: "countered" },
      },
    ],
  },
];

const DISPUTES = [
  {
    subject: "Request for an update on the tomato greenhouse project",
    description:
      "Funding was completed two weeks ago but I have not received a site update or a " +
      "disbursement proposal. Kindly share the current status and the next steps.",
    raisedBy: "investor1",
    title: "Tomato Greenhouse Horticulture Project",
    status: "open",
  },
  {
    subject: "Clarification needed on catfish pond fund usage",
    description:
      "I would like a clearer breakdown of how the first disbursement for pond construction " +
      "was spent. The photos shared so far do not show all six ponds.",
    raisedBy: "investor2",
    title: "Catfish Pond Expansion in Rivers",
    status: "under_review",
  },
];

const DEPOSITS = [
  {
    user: "investor1",
    reference: "SEED-DEP-TUNDE-001",
    amount: 2500000,
    description: "Demo wallet deposit - Paystack sandbox",
  },
  {
    user: "investor1",
    reference: "SEED-DEP-TUNDE-002",
    amount: 1450000,
    description: "Demo wallet top-up - Paystack sandbox",
  },
  {
    user: "investor2",
    reference: "SEED-DEP-NGOZI-001",
    amount: 2370000,
    description: "Demo wallet deposit - Paystack sandbox",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Seed steps
// ─────────────────────────────────────────────────────────────────────────────

async function listAllAuthUsers(admin) {
  const users = [];
  const perPage = 1000;

  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    check(error, "Could not list auth users");
    const batch = data?.users ?? [];
    users.push(...batch);
    if (batch.length < perPage) break;
  }
  return users;
}

async function ensureUsers(admin) {
  const existingUsers = await listAllAuthUsers(admin);
  const usersByEmail = new Map(existingUsers.map((user) => [user.email?.toLowerCase(), user]));
  const ids = {};

  for (const demo of DEMO_USERS) {
    let user = usersByEmail.get(demo.email);

    if (!user) {
      const { data, error } = await admin.auth.admin.createUser({
        email: demo.email,
        password: demo.password,
        email_confirm: true,
        user_metadata: demo.metadata,
      });
      check(error, `Could not create auth user ${demo.email}`);
      user = data.user;
      counts.users += 1;
      usersByEmail.set(demo.email, user);
    }

    if (!user?.id) throw new Error(`No id returned for auth user ${demo.email}`);
    ids[demo.key] = user.id;
  }

  return ids;
}

async function ensureProfiles(admin, ids) {
  for (const demo of DEMO_USERS) {
    const id = ids[demo.key];
    const { data: existing, error } = await admin
      .from("profiles")
      .select("id, kyc_status")
      .eq("id", id)
      .maybeSingle();
    check(error, `Could not read profile for ${demo.email}`);

    // Fields the handle_new_user trigger does not copy, plus safe profile fields.
    const roleFields = {
      farm_name: demo.metadata.farm_name ?? null,
      farm_size_hectares: demo.metadata.farm_size_hectares ?? null,
      primary_crop: demo.metadata.primary_crop ?? null,
      preferred_sector: demo.metadata.preferred_sector ?? null,
      investment_budget: demo.metadata.investment_budget ?? null,
    };

    if (!existing) {
      const timestamp = nowIso();
      const { error: insertError } = await admin.from("profiles").insert({
        id,
        role: demo.metadata.role,
        full_name: demo.metadata.full_name,
        email: demo.email,
        phone: demo.metadata.phone,
        date_of_birth: demo.metadata.date_of_birth,
        address: demo.metadata.address,
        city: demo.metadata.city,
        state: demo.metadata.state,
        id_type: demo.metadata.id_type,
        id_number: demo.metadata.id_number,
        bank_name: demo.metadata.bank_name,
        bank_account_number: demo.metadata.bank_account_number,
        bank_account_name: demo.metadata.bank_account_name,
        kyc_status: "verified",
        kyc_submitted_at: timestamp,
        kyc_reviewed_at: timestamp,
        ...roleFields,
      });
      check(insertError, `Could not create profile for ${demo.email}`);
      counts.profiles += 1;
      continue;
    }

    // The trigger creates the profile with pending KYC and does not copy the
    // role-specific columns, so keep those in sync on every run.
    const { error: updateError } = await admin
      .from("profiles")
      .update({
        full_name: demo.metadata.full_name,
        phone: demo.metadata.phone,
        address: demo.metadata.address,
        city: demo.metadata.city,
        state: demo.metadata.state,
        ...roleFields,
      })
      .eq("id", id);
    check(updateError, `Could not update profile for ${demo.email}`);

    if (existing.kyc_status !== "verified") {
      const { error: kycError } = await admin
        .from("profiles")
        .update({ kyc_status: "verified", kyc_reviewed_at: nowIso() })
        .eq("id", id);
      if (kycError) {
        // Some deployments keep the profile guard trigger strict for the
        // service role; this is not fatal for the demo data.
        console.warn(
          `  ! KYC could not be auto-verified for ${demo.email}: ${kycError.message}`
        );
      }
    }
  }
}

async function ensureListings(admin, ids) {
  const titles = LISTINGS.map((listing) => listing.title);
  const { data: existing, error } = await admin
    .from("listings")
    .select("id, title")
    .in("title", titles);
  check(error, "Could not read existing listings");

  const idByTitle = new Map((existing ?? []).map((listing) => [listing.title, listing.id]));
  const missing = LISTINGS.filter((listing) => !idByTitle.has(listing.title));

  if (missing.length > 0) {
    const rows = missing.map((listing) => ({
      farmer_id: ids[listing.farmer],
      title: listing.title,
      description: listing.description,
      category: listing.category,
      location: listing.location,
      funding_model: listing.funding_model,
      amount_requested: listing.amount_requested,
      amount_raised: 0,
      equity_offered: listing.equity_offered,
      fixed_gain_rate: listing.fixed_gain_rate,
      duration_months: listing.duration_months,
      status: "active",
      image_urls: [],
    }));

    const { data: inserted, error: insertError } = await admin
      .from("listings")
      .insert(rows)
      .select("id, title");
    check(insertError, "Could not seed listings");
    for (const listing of inserted ?? []) idByTitle.set(listing.title, listing.id);
    counts.listings += inserted?.length ?? 0;
  }

  for (const title of titles) {
    if (!idByTitle.has(title)) throw new Error(`Missing listing after seeding: ${title}`);
  }
  return idByTitle;
}

async function ensureInvestments(admin, ids, listingIds) {
  const planned = new Map();
  for (const item of INVESTMENTS) {
    const listingId = listingIds.get(item.title);
    const investorId = ids[item.investor];
    if (!listingId || !investorId) throw new Error(`Invalid investment seed: ${item.title}`);
    const key = pairKey(listingId, investorId);
    const current = planned.get(key) ?? { listing_id: listingId, investor_id: investorId, amount: 0 };
    current.amount += item.amount;
    planned.set(key, current);
  }

  const listingIdList = [...new Set([...planned.values()].map((item) => item.listing_id))];
  const { data: existing, error } = await admin
    .from("investments")
    .select("listing_id, investor_id")
    .in("listing_id", listingIdList);
  check(error, "Could not read existing investments");

  const existingKeys = new Set(
    (existing ?? []).map((item) => pairKey(item.listing_id, item.investor_id))
  );
  const missing = [...planned.values()].filter((item) => !existingKeys.has(pairKey(item.listing_id, item.investor_id)));

  if (missing.length > 0) {
    const { error: insertError } = await admin
      .from("investments")
      .insert(missing.map((item) => ({ ...item, status: "active" })));
    check(insertError, "Could not seed investments");
    counts.investments += missing.length;
  }

  // Keep amount_raised in sync with the ledger so listing detail pages add up.
  const { data: allInvestments, error: sumError } = await admin
    .from("investments")
    .select("listing_id, amount")
    .in("listing_id", listingIdList);
  check(sumError, "Could not total seeded investments");

  const raised = new Map();
  for (const item of allInvestments ?? []) {
    raised.set(item.listing_id, (raised.get(item.listing_id) ?? 0) + Number(item.amount));
  }

  for (const [listingId, amount] of raised) {
    const { error: updateError } = await admin
      .from("listings")
      .update({ amount_raised: amount, status: "active" })
      .eq("id", listingId);
    check(updateError, `Could not set amount_raised for listing ${listingId}`);
  }
}

async function ensureOffers(admin, ids, listingIds) {
  const offerListingIds = OFFERS.map((offer) => listingIds.get(offer.title));
  const { data: existingOffers, error } = await admin
    .from("offers")
    .select("id, listing_id, investor_id")
    .in("listing_id", offerListingIds);
  check(error, "Could not read existing offers");

  const existingKeys = new Set(
    (existingOffers ?? []).map((offer) => pairKey(offer.listing_id, offer.investor_id))
  );

  for (const offer of OFFERS) {
    const listingId = listingIds.get(offer.title);
    const investorId = ids[offer.investor];
    const listing = LISTINGS.find((item) => item.title === offer.title);
    if (!listingId || !investorId || !listing) throw new Error(`Invalid offer seed: ${offer.title}`);
    if (existingKeys.has(pairKey(listingId, investorId))) continue;

    const timestamp = nowIso();
    const { data: inserted, error: insertError } = await admin
      .from("offers")
      .insert({
        listing_id: listingId,
        investor_id: investorId,
        farmer_id: ids[listing.farmer],
        amount: offer.amount,
        equity_offered: offer.equity_offered,
        fixed_gain_rate: offer.fixed_gain_rate,
        duration_months: offer.duration_months,
        status: offer.status,
        latest_message: offer.messages[offer.messages.length - 1].body,
        updated_by: ids[offer.updatedBy],
        created_at: timestamp,
        updated_at: timestamp,
      })
      .select("id")
      .single();
    check(insertError, `Could not seed offer for ${offer.title}`);
    counts.offers += 1;

    if (!inserted?.id) throw new Error(`No id returned for offer on ${offer.title}`);
    const messages = offer.messages.map((message) => ({
      offer_id: inserted.id,
      sender_id: ids[message.sender],
      body: message.body,
      offer_snapshot: message.snapshot,
    }));
    const { error: messageError } = await admin.from("offer_messages").insert(messages);
    check(messageError, `Could not seed offer messages for ${offer.title}`);
    counts.offerMessages += messages.length;
  }
}

async function ensureDisputes(admin, ids, listingIds) {
  const subjects = DISPUTES.map((dispute) => dispute.subject);
  const { data: existing, error } = await admin
    .from("disputes")
    .select("subject")
    .in("subject", subjects);
  check(error, "Could not read existing disputes");

  const existingSubjects = new Set((existing ?? []).map((dispute) => dispute.subject));
  const missing = DISPUTES.filter((dispute) => !existingSubjects.has(dispute.subject));
  if (missing.length === 0) return;

  const rows = missing.map((dispute) => ({
    raised_by: ids[dispute.raisedBy],
    listing_id: listingIds.get(dispute.title),
    investment_id: null,
    disbursement_request_id: null,
    subject: dispute.subject,
    description: dispute.description,
    status: dispute.status,
    resolution: null,
    resolved_by: null,
    resolved_at: null,
  }));
  const { error: insertError } = await admin.from("disputes").insert(rows);
  check(insertError, "Could not seed disputes");
  counts.disputes += rows.length;
}

async function ensureDeposits(admin, ids) {
  const references = DEPOSITS.map((deposit) => deposit.reference);
  const { data: existing, error } = await admin
    .from("transactions")
    .select("reference")
    .in("reference", references);
  check(error, "Could not read existing transactions");

  const existingReferences = new Set((existing ?? []).map((tx) => tx.reference));
  const missing = DEPOSITS.filter((deposit) => !existingReferences.has(deposit.reference));
  if (missing.length === 0) return;

  const rows = missing.map((deposit) => ({
    user_id: ids[deposit.user],
    type: "deposit",
    amount: deposit.amount,
    status: "completed",
    reference: deposit.reference,
    paystack_reference: null,
    description: deposit.description,
    listing_id: null,
    disbursement_request_id: null,
    metadata: { source: "demo_seed" },
  }));
  const { error: insertError } = await admin.from("transactions").insert(rows);
  check(insertError, "Could not seed deposit transactions");
  counts.deposits += rows.length;
}

async function ensureWallets(admin, ids, listingIds) {
  const { data: investments, error } = await admin
    .from("investments")
    .select("listing_id, amount")
    .in("listing_id", [...new Set(listingIds.values())]);
  check(error, "Could not total escrow balances");

  const escrowByListing = new Map();
  for (const investment of investments ?? []) {
    escrowByListing.set(
      investment.listing_id,
      (escrowByListing.get(investment.listing_id) ?? 0) + Number(investment.amount)
    );
  }

  const farmerEscrow = (key) =>
    LISTINGS.filter((listing) => listing.farmer === key).reduce(
      (total, listing) => total + (escrowByListing.get(listingIds.get(listing.title)) ?? 0),
      0
    );

  const balances = {
    farmer1: { balance: 25000, escrow_balance: farmerEscrow("farmer1") },
    farmer2: { balance: 25000, escrow_balance: farmerEscrow("farmer2") },
    investor1: { balance: 2000000, escrow_balance: 0 },
    investor2: { balance: 1200000, escrow_balance: 0 },
  };

  for (const demo of DEMO_USERS) {
    const userId = ids[demo.key];
    const values = balances[demo.key];
    const { data: existing, error: readError } = await admin
      .from("wallets")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    check(readError, `Could not read wallet for ${demo.email}`);

    if (!existing) {
      const { error: insertError } = await admin.from("wallets").insert({
        user_id: userId,
        balance: values.balance,
        escrow_balance: values.escrow_balance,
        mediation_balance: 0,
      });
      check(insertError, `Could not create wallet for ${demo.email}`);
      counts.wallets += 1;
    } else {
      const { error: updateError } = await admin
        .from("wallets")
        .update({ ...values, mediation_balance: 0 })
        .eq("user_id", userId);
      check(updateError, `Could not update wallet for ${demo.email}`);
    }
  }
}

function printSummary() {
  console.log("\nClover demo seed complete.");
  console.log("Rows created this run (existing rows were reused):");
  console.log(`  auth users:        ${counts.users}`);
  console.log(`  profiles:          ${counts.profiles}`);
  console.log(`  wallets:           ${counts.wallets}`);
  console.log(`  listings:          ${counts.listings}`);
  console.log(`  investments:       ${counts.investments}`);
  console.log(`  offers:            ${counts.offers}`);
  console.log(`  offer messages:    ${counts.offerMessages}`);
  console.log(`  disputes:          ${counts.disputes}`);
  console.log(`  deposits:          ${counts.deposits}`);

  console.log("\nDemo login credentials:");
  for (const user of DEMO_USERS) {
    console.log(`  ${user.email} / ${user.password}  (${user.label})`);
  }
  console.log("\nRe-run 'npm run seed' at any time; it will not duplicate demo rows.\n");
}

async function main() {
  const env = getEnv();
  requireEnv(env);

  const admin = createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  console.log("Seeding Clover demo data...");
  const ids = await ensureUsers(admin);
  await ensureProfiles(admin, ids);
  const listingIds = await ensureListings(admin, ids);
  await ensureInvestments(admin, ids, listingIds);
  await ensureOffers(admin, ids, listingIds);
  await ensureDisputes(admin, ids, listingIds);
  await ensureDeposits(admin, ids);
  await ensureWallets(admin, ids, listingIds);
  printSummary();
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\nSeed failed: ${message}`);
  process.exit(1);
});
