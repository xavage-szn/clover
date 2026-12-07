import type { SupabaseClient } from "@supabase/supabase-js";
import { loadPlatformSettings } from "@/lib/settings";
import { between, hashFraction, pick } from "@/lib/simulation/templates";

/**
 * The loan and company-share side of the simulation. Bots lend at competing rates, repay on time,
 * register companies, sell and buy shares, trade them, and the companies earn and pay dividends.
 * Every movement of money goes through the SQL functions, exactly as it does for real users.
 */

type Db = SupabaseClient;
type Bot = { id: string; email: string; full_name: string };
type Row = Record<string, any>;

const naira = (value: number) => `₦${Math.round(value).toLocaleString("en-NG")}`;
const round = (value: number, step: number) => Math.round(value / step) * step;

async function rpc(db: Db, fn: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

async function topUp(db: Db, ids: string[], floor = 150_000, to = 3_000_000) {
  if (ids.length === 0) return;
  await db.from("wallets").update({ balance: to }).in("user_id", ids).lt("balance", floor);
}

// ─────────────────────────────────────────────────────────────────────────────
// Loans
// ─────────────────────────────────────────────────────────────────────────────

/** A bot lender bids on an open loan at its own rate. Several lenders can fund one loan at different rates. */
export async function botLoanBid(db: Db, investors: Bot[], farmerIds: Set<string>) {
  const { data } = await db
    .from("listings")
    .select("id, title, farmer_id, amount_requested, amount_raised, fixed_gain_rate, duration_months")
    .eq("status", "active")
    .eq("funding_model", "fixed_gain");
  const open = ((data ?? []) as Row[]).filter((row) => Number(row.amount_requested) - Number(row.amount_raised) >= 1000);
  if (open.length === 0) return null;

  const listing = pick(open);
  const requested = Number(listing.amount_requested);
  const remaining = requested - Number(listing.amount_raised);
  const limits = await loadPlatformSettings(db);
  const cap = Math.round((requested * limits.max_investor_share_pct) / 100);

  const { data: holders } = await db.from("investments").select("investor_id, amount").eq("listing_id", listing.id).neq("status", "cancelled");
  const held = new Map<string, number>();
  for (const row of (holders ?? []) as Row[]) held.set(row.investor_id, (held.get(row.investor_id) ?? 0) + Number(row.amount));
  const candidates = investors.filter((bot) => bot.id !== listing.farmer_id && cap - (held.get(bot.id) ?? 0) >= 1000);
  if (candidates.length === 0) return null;
  const lender = pick(candidates);

  const amount = Math.min(Math.max(1000, round(requested * between(0.15, 0.5), 1000)), cap - (held.get(lender.id) ?? 0), remaining);
  if (amount < 1000) return null;

  // Lenders disagree: some take the asking rate, some want more, a few undercut.
  const ask = Number(listing.fixed_gain_rate ?? 10);
  const rate = Math.min(40, Math.max(1, Math.round(ask * pick([0.8, 1, 1, 1, 1.25, 1.6, 2]) * 2) / 2));
  const months = Number(listing.duration_months ?? 1);

  const { data: profile } = await db.from("profiles").select("bank_name, bank_account_number, bank_account_name").eq("id", lender.id).maybeSingle();
  const bank = (profile as Row | null)?.bank_name ?? "Access Bank";
  const account = String((profile as Row | null)?.bank_account_number ?? "0000000000").padStart(10, "0").slice(-10);
  const accountName = (profile as Row | null)?.bank_account_name ?? lender.full_name;

  await topUp(db, [lender.id]);

  // A real farmer answers the offer themselves in the messenger.
  if (!farmerIds.has(listing.farmer_id)) {
    await rpc(db, "sim_offer_loan", {
      p_listing_id: listing.id,
      p_lender_id: lender.id,
      p_amount: amount,
      p_rate: rate,
      p_months: months,
      p_message: `I can lend ${naira(amount)} at ${rate}% interest. Repayment goes to my ${bank} account.`,
      p_bank: bank,
      p_account: account,
      p_account_name: accountName,
    });
    return `${lender.full_name} offered ${naira(amount)} at ${rate}% on "${listing.title}"`;
  }

  // A demo business accepts any rate up to a limit it is comfortable with.
  const limit = ask * (0.9 + hashFraction(listing.id) * 1.1);
  if (rate > limit) return `${lender.full_name} offered ${rate}% on "${listing.title}" and the business declined (asking ${ask}%)`;
  await rpc(db, "sim_make_loan", {
    p_listing_id: listing.id,
    p_lender_id: lender.id,
    p_amount: amount,
    p_rate: rate,
    p_months: months,
    p_bank: bank,
    p_account: account,
    p_account_name: accountName,
    p_ask_rate: ask,
  });
  return `${lender.full_name} lent ${naira(amount)} at ${rate}% to "${listing.title}" (asking ${ask}%)`;
}

/** Loans reaching their due date are repaid by demo businesses; others are marked overdue. */
export async function repayDueLoans(db: Db, farmerIds: Set<string>) {
  await db.rpc("mark_overdue_loans");
  const { data } = await db
    .from("loans")
    .select("id, borrower_id")
    .in("status", ["active", "overdue"])
    .lte("due_at", new Date().toISOString())
    .limit(20);
  const due = ((data ?? []) as Row[]).filter((row) => farmerIds.has(row.borrower_id));
  const results = await Promise.allSettled(due.map((row) => rpc(db, "settle_loan", { p_loan_id: row.id, p_mint: true })));
  const done = results.filter((result) => result.status === "fulfilled").length;
  return done > 0 ? `${done} loan${done === 1 ? "" : "s"} repaid with interest` : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Companies and shares
// ─────────────────────────────────────────────────────────────────────────────

const STEMS = [
  "Green Valley", "Sunrise", "Harvest Moon", "Delta", "Savanna", "Riverbend", "Golden Grain", "Palm Crest",
  "Oasis", "Northern Star", "Blue Delta", "Terra Nova", "Highland", "Clearwater", "Bright Acre", "Red Soil",
  "Cedar Ridge", "Kingfisher", "Ironwood", "Lagoon", "Baobab", "Evergreen", "Sahel", "Mangrove",
];
const SUFFIXES = ["Agro", "Farms", "Foods", "Agri", "Harvest", "Produce"];
const SECTORS = ["Crop Farming", "Horticulture", "Aquaculture", "Poultry", "Livestock", "Agro Processing"];

function tickerFor(name: string, attempt: number) {
  const letters = name.toUpperCase().replace(/[^A-Z ]/g, "");
  const initials = letters.split(" ").map((word) => word[0]).join("");
  const consonants = letters.replace(/[AEIOU ]/g, "");
  const base = (initials + consonants).slice(0, 4);
  if (attempt === 0) return base.padEnd(3, "X").slice(0, 4);
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let out = base.slice(0, 3);
  for (let index = 0; index < 1 + Math.min(2, attempt); index += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out.slice(0, 5);
}

/** A demo business registers a company with a ticker and an opening price. */
export async function botRegisterCompany(db: Db, farmers: Bot[], investors: Bot[] = []) {
  const { count } = await db.from("companies").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= 30) return null;
  const owned = new Map<string, number>();
  const { data: existing } = await db.from("companies").select("owner_id");
  for (const row of (existing ?? []) as Row[]) owned.set(row.owner_id, (owned.get(row.owner_id) ?? 0) + 1);
  // Any demo farmer can found a company, whether the simulation or the seed created the account.
  const pool = farmers.filter((bot) => (owned.get(bot.id) ?? 0) < 1);
  if (pool.length === 0) return null;
  const owner = pick(pool);

  const name = `${pick(STEMS)} ${pick(SUFFIXES)}`;
  const price = pick([50, 100, 250]);
  const totalShares = pick([5_000, 10_000, 20_000]);
  const deposit = price * totalShares;
  // The owner needs the full capital deposit in the wallet before registering.
  await db.from("wallets").update({ balance: deposit + 250_000 }).eq("user_id", owner.id).lt("balance", deposit + 250_000);

  // Some companies start with partners who hold a slice of the shares.
  const partnerPool = [...investors, ...farmers].filter((bot) => bot.id !== owner.id);
  const partners: { email: string; units: number }[] = [];
  if (partnerPool.length > 0 && Math.random() < 0.5) {
    const count = Math.random() < 0.5 ? 1 : 2;
    const chosen = new Set<string>();
    while (partners.length < count && chosen.size < partnerPool.length) {
      const partner = pick(partnerPool);
      if (chosen.has(partner.id)) continue;
      chosen.add(partner.id);
      partners.push({ email: partner.email, units: Math.floor(totalShares * between(0.05, 0.15)) });
    }
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const ticker = tickerFor(name, attempt);
    try {
      await rpc(db, "core_register_company", {
        p_owner: owner.id,
        p_name: name,
        p_ticker: ticker,
        p_sector: pick(SECTORS),
        p_description: `${name} grows and sells produce across Nigeria. Profits are shared with shareholders as dividends and reinvested to grow the company. This is a demo company run by a simulated owner.`,
        p_initial_price: price,
        p_total_shares: totalShares,
        p_partners: partners,
      });
      return `${owner.full_name} registered ${name} as ${ticker} with a ${naira(deposit)} capital deposit${partners.length > 0 ? ` and ${partners.length} partner${partners.length > 1 ? "s" : ""}` : ""}. It is waiting for admin approval`;
    } catch (error) {
      if (!/ticker|taken|already/i.test(String(error))) throw error;
    }
  }
  return null;
}

/**
 * New companies wait for an admin. The simulation only approves its own demo companies, and only
 * while auto-approval is on (set SIM_AUTO_APPROVE=false to leave every company for the admin).
 */
export async function botGoLive(db: Db) {
  if (process.env.SIM_AUTO_APPROVE === "false") return null;
  const { data } = await db
    .from("companies")
    .select("id, owner_id, name, ticker, status")
    .in("status", ["queued", "registered"])
    .lte("created_at", new Date(Date.now() - 30_000).toISOString())
    .limit(10);
  const waiting = (data ?? []) as Row[];
  if (waiting.length === 0) return null;

  const { data: owners } = await db.from("profiles").select("id, email").in("id", waiting.map((company) => company.owner_id));
  const botOwners = new Set(((owners ?? []) as Row[]).filter((owner) => /@demo\.clover\.app$/i.test(String(owner.email))).map((owner) => owner.id));

  const approved: string[] = [];
  for (const company of waiting) {
    if (!botOwners.has(company.owner_id)) continue;
    await rpc(db, "release_company", { p_company_id: company.id });
    await db
      .from("companies")
      .update({ reviewed_at: new Date().toISOString(), review_note: "Approved automatically by the simulation" })
      .eq("id", company.id);
    approved.push(`${company.name} (${company.ticker})`);
  }
  return approved.length > 0 ? `${approved.join(", ")} approved and listed` : null;
}

/** A listed company pays for the verified checkmark. */
export async function botVerifyCompany(db: Db) {
  const { data } = await db
    .from("companies")
    .select("id, owner_id, name, ticker, went_live_at")
    .eq("status", "live")
    .eq("verified", false)
    .lte("went_live_at", new Date(Date.now() - 30_000).toISOString())
    .limit(5);
  const company = pick(((data ?? []) as Row[]).filter((row) => hashFraction(row.id) < 0.6));
  if (!company) return null;
  const { data: settings } = await db.from("platform_settings").select("verification_fee").eq("id", 1).maybeSingle();
  const fee = Number((settings as Row | null)?.verification_fee ?? 50_000);
  await db.from("wallets").update({ balance: fee + 100_000 }).eq("user_id", company.owner_id).lt("balance", fee + 100_000);
  await rpc(db, "core_verify_company", { p_owner: company.owner_id, p_company_id: company.id });
  return `${company.name} (${company.ticker}) paid ${naira(fee)} and got the verified checkmark`;
}

/** A live company lists some of its shares as an opportunity. */
export async function botListShares(db: Db, farmerIds: Set<string>) {
  const { data: offerings } = await db.from("listings").select("company_id").eq("status", "active").not("company_id", "is", null);
  const busy = new Set(((offerings ?? []) as Row[]).map((row) => row.company_id));
  if (busy.size >= 6) return null;
  const { data } = await db.from("companies").select("id, owner_id, ticker, name, total_shares, price").eq("status", "live");
  const eligible = ((data ?? []) as Row[]).filter((company) => farmerIds.has(company.owner_id) && !busy.has(company.id));
  if (eligible.length === 0) return null;
  const company = pick(eligible);

  const { data: holding } = await db.from("company_holdings").select("units").eq("company_id", company.id).eq("user_id", company.owner_id).maybeSingle();
  const free = Number((holding as Row | null)?.units ?? 0);
  const units = Math.floor(Math.min(free, Number(company.total_shares) * between(0.03, 0.1)));
  if (units < 100) return null;
  await rpc(db, "core_list_shares", { p_owner: company.owner_id, p_company_id: company.id, p_units: units });
  return `${company.name} listed ${units.toLocaleString("en-NG")} ${company.ticker} shares at ${naira(Number(company.price))}`;
}

/** A bot investor buys shares from a company's offering. */
export async function botBuyOffering(db: Db, investors: Bot[]) {
  const { data } = await db
    .from("listings")
    .select("id, company_id, farmer_id, amount_requested, amount_raised, share_price")
    .eq("status", "active")
    .not("company_id", "is", null);
  const open = ((data ?? []) as Row[]).filter((row) => Number(row.amount_requested) - Number(row.amount_raised) >= Number(row.share_price));
  if (open.length === 0) return null;
  const listing = pick(open);
  const investor = pick(investors.filter((bot) => bot.id !== listing.farmer_id));
  if (!investor) return null;

  const left = Math.floor((Number(listing.amount_requested) - Number(listing.amount_raised)) / Number(listing.share_price));
  const units = Math.max(1, Math.min(left, Math.floor(left * between(0.1, 0.5))));
  await topUp(db, [investor.id]);
  const result = (await rpc(db, "core_buy_offering", { p_buyer: investor.id, p_listing_id: listing.id, p_units: units })) as Row;
  const { data: company } = await db.from("companies").select("ticker").eq("id", listing.company_id).maybeSingle();
  return `${investor.full_name} bought ${units.toLocaleString("en-NG")} ${(company as Row | null)?.ticker ?? ""} shares for ${naira(Number(result?.amount ?? 0))}`;
}

/**
 * Each company has its own slow mood that swings between good and bad stretches. It makes prices rise for a
 * while, then slip, instead of climbing all the time. Returns a value between -1 and 1.
 */
function companyDrift(id: string) {
  const period = (6 + hashFraction(id) * 8) * 60_000; // each company swings on its own 6 to 14 minute cycle
  return Math.sin(Date.now() / period + hashFraction(`${id}phase`) * Math.PI * 2);
}

/** Bots buy and sell on the market, so prices move and charts have something to show. */
export async function botTradeShares(db: Db, investors: Bot[]) {
  const { data } = await db.from("companies").select("id, ticker, total_shares, market_units, liquidity, price, initial_price").eq("status", "live");
  const companies = (data ?? []) as Row[];
  if (companies.length === 0) return null;
  const company = pick(companies);
  const investor = pick(investors);
  // Buyers dominate in a good stretch and sellers in a bad one, so the price follows the company's mood both ways.
  const mood = Math.min(0.85, Math.max(0.15, 0.5 + companyDrift(company.id) * 0.3 + (hashFraction(company.id) - 0.5) * 0.1));

  const { data: holding } = await db.from("company_holdings").select("units").eq("company_id", company.id).eq("user_id", investor.id).maybeSingle();
  const owned = Number((holding as Row | null)?.units ?? 0);
  const total = Number(company.total_shares);

  let side: "buy" | "sell" = Math.random() < mood ? "buy" : "sell";
  if (side === "sell" && owned < 1) side = "buy";
  let units = Math.floor(total * between(0.0005, 0.004));
  if (side === "sell") units = Math.min(owned, Math.max(1, Math.floor(owned * between(0.2, 0.6))));
  if (side === "buy") units = Math.min(units, Math.floor(Number(company.market_units)));
  if (units < 1) return null;
  // A sale the reserve cannot cover would fail, so scale it to what the market can absorb.
  if (side === "sell") units = Math.min(units, Math.max(1, Math.floor(Number(company.liquidity) / (Number(company.price) * 1.1))));

  await topUp(db, [investor.id]);
  const result = (await rpc(db, "core_market_order", {
    p_user: investor.id,
    p_company_id: company.id,
    p_side: side,
    p_units: units,
  })) as Row;
  return `${investor.full_name} ${side === "buy" ? "bought" : "sold"} ${units.toLocaleString("en-NG")} ${company.ticker} at ${naira(Number(result?.price ?? company.price))}`;
}

/** Companies earn (or miss) profit. Part is paid to shareholders, the rest is reinvested and lifts the share price. */
export async function botCompanyProfit(db: Db) {
  const { data } = await db.from("companies").select("id, ticker, total_shares, price, last_tick_at").eq("status", "live");
  const due = ((data ?? []) as Row[]).filter((company) => !company.last_tick_at || Date.now() - new Date(company.last_tick_at).getTime() > 20_000);
  if (due.length === 0) return null;
  const company = pick(due);

  const temperament = 0.25 + hashFraction(company.id) * 1.2;
  const marketCap = Number(company.price) * Number(company.total_shares);
  // Mostly good periods, sometimes a weak one.
  const drift = companyDrift(company.id);
  const lossChance = Math.min(0.6, 0.18 + Math.max(0, -drift) * 0.35);
  const pct = Math.random() < lossChance ? -between(0.004, 0.02) * (1 + Math.max(0, -drift)) : between(0.003, 0.03) * temperament * (1 + drift * 0.4);
  const profit = Math.round(marketCap * pct);
  if (profit === 0) return null;
  const paid = (await rpc(db, "apply_company_profit", { p_company_id: company.id, p_profit: profit })) as number;
  return profit > 0
    ? `${company.ticker} earned ${naira(profit)}: ${naira(Number(paid ?? 0))} paid as dividends, the rest reinvested`
    : `${company.ticker} had a weak period and lost ${naira(-profit)}`;
}
