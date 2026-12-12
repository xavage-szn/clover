import type { SupabaseClient } from "@supabase/supabase-js";
import { botPassword } from "@/lib/bot-negotiation";
import { BOT_EMAIL_DOMAIN } from "@/lib/bots";
import { loadPlatformSettings } from "@/lib/settings";
import {
  botBuyOffering,
  botCompanyProfit,
  botGoLive,
  botListShares,
  botLoanBid,
  botRegisterCompany,
  botVerifyCompany,
  botTradeShares,
  repayDueLoans,
} from "@/lib/simulation/lending-market";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  BOT_FARMER_NAMES,
  BOT_INVESTOR_NAMES,
  between,
  hashFraction,
  makeListingDraft,
  pick,
  pickPurpose,
} from "@/lib/simulation/templates";

/**
 * The market simulation. Each tick does the housekeeping every project needs (close votes,
 * settle matured projects, expire raises that never filled) and then rolls a handful of random
 * events that run at the same time: bots invest, farmers ask for funds, investors vote, profit
 * arrives, and new opportunities appear. Money only ever moves through the SQL functions.
 */

type Db = SupabaseClient;
type Bot = { id: string; email: string; full_name: string };
type Row = Record<string, any>;

const MIN_FARMERS = 12;
const MIN_INVESTORS = 24;
const BOT_WALLET_FLOOR = 150_000;
const BOT_WALLET_TOPUP = 3_000_000;
const MAX_OPEN_LISTINGS = 20;

const EVENTS_PER_TICK = { low: 2, normal: 4, high: 8 } as const;

function admin(): Db {
  return createAdminClient() as unknown as Db;
}

const round = (value: number, step: number) => Math.round(value / step) * step;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function rpc(db: Db, fn: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Bots
// ─────────────────────────────────────────────────────────────────────────────

let botCache: { at: number; farmers: Bot[]; investors: Bot[] } | null = null;

async function loadBots(db: Db, fresh = false) {
  if (!fresh && botCache && Date.now() - botCache.at < 30_000) return botCache;
  const { data } = await db
    .from("profiles")
    .select("id, email, full_name, role")
    .ilike("email", `%${BOT_EMAIL_DOMAIN}`);
  const rows = (data ?? []) as (Bot & { role: string })[];
  botCache = {
    at: Date.now(),
    farmers: rows.filter((row) => row.role === "farmer"),
    investors: rows.filter((row) => row.role === "investor"),
  };
  return botCache;
}

/** Creates one demo account. The profile and wallet are written directly, so a fragile signup trigger cannot block it. */
async function createBot(db: Db, role: "farmer" | "investor", index: number, name: string) {
  const email = `${role}.bot${index}${BOT_EMAIL_DOMAIN}`;
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: botPassword(email),
    email_confirm: true,
    // A non-null invalid role makes the signup trigger skip its insert; the profile is created below.
    user_metadata: { role: "none", full_name: name },
  });

  let userId = data?.user?.id;
  if (error) {
    if (!/already|registered|exists/i.test(error.message)) throw new Error(`${email}: ${error.message}`);
    // The account exists from an earlier run. Make sure it also has a profile.
    const { data: existing } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
    userId = (existing as { id?: string } | null)?.id;
    if (!userId) {
      const { data: users } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
      userId = users?.users?.find((user) => user.email?.toLowerCase() === email)?.id;
    }
    if (!userId) throw new Error(`${email}: account exists but could not be found`);
  }
  if (!userId) throw new Error(`${email}: no user id returned`);

  const { error: profileError } = await db.from("profiles").upsert(
    {
      id: userId,
      role,
      full_name: name,
      email,
      phone: "08000000000",
      date_of_birth: "1990-01-01",
      address: "1 Demo Street",
      city: "Lagos",
      state: "Lagos",
      id_type: "nin",
      id_number: `BOT${role === "farmer" ? "F" : "I"}${String(index).padStart(6, "0")}`,
      bank_name: "Access Bank",
      bank_account_number: `00000${String(index).padStart(5, "0")}`,
      bank_account_name: name,
      kyc_status: "verified",
    },
    { onConflict: "id", ignoreDuplicates: true }
  );
  if (profileError) throw new Error(`${email} profile: ${profileError.message}`);

  const { error: walletError } = await db.from("wallets").upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  if (walletError) throw new Error(`${email} wallet: ${walletError.message}`);
}

/** Makes sure enough demo farmers and investors exist, so a fresh project simulates out of the box. */
async function ensureBots(db: Db): Promise<{ bots: Awaited<ReturnType<typeof loadBots>>; error: string | null }> {
  const bots = await loadBots(db);
  if (bots.farmers.length >= MIN_FARMERS && bots.investors.length >= MIN_INVESTORS) return { bots, error: null };

  const startFarmer = nextBotIndex(bots.farmers);
  const startInvestor = nextBotIndex(bots.investors);
  const jobs: (() => Promise<void>)[] = [];
  for (let offset = 0; offset < Math.max(0, MIN_FARMERS - bots.farmers.length); offset += 1) {
    const index = startFarmer + offset;
    jobs.push(() => createBot(db, "farmer", index, BOT_FARMER_NAMES[index % BOT_FARMER_NAMES.length] as string));
  }
  for (let offset = 0; offset < Math.max(0, MIN_INVESTORS - bots.investors.length); offset += 1) {
    const index = startInvestor + offset;
    jobs.push(() => createBot(db, "investor", index, BOT_INVESTOR_NAMES[index % BOT_INVESTOR_NAMES.length] as string));
  }
  const results = await inBatches(jobs, 5);
  const failure = results.find((result) => result.status === "rejected") as PromiseRejectedResult | undefined;
  const fresh = await loadBots(db, true);
  return { bots: fresh, error: failure ? message(failure.reason) : null };
}

async function topUpInvestors(db: Db, investors: Bot[]) {
  if (investors.length === 0) return;
  await db
    .from("wallets")
    .update({ balance: BOT_WALLET_TOPUP })
    .in("user_id", investors.map((bot) => bot.id))
    .lt("balance", BOT_WALLET_FLOOR);
}

// ─────────────────────────────────────────────────────────────────────────────
// Housekeeping
// ─────────────────────────────────────────────────────────────────────────────

async function finalizeVotes(db: Db) {
  const { data } = await db
    .from("disbursement_requests")
    .select("id")
    .eq("status", "pending")
    .lte("voting_ends_at", new Date().toISOString());
  const results = await Promise.allSettled(
    ((data ?? []) as Row[]).map((row) => rpc(db, "finalize_disbursement", { p_request_id: row.id }))
  );
  const done = results.filter((result) => result.status === "fulfilled").length;
  return done > 0 ? `Closed ${done} vote${done === 1 ? "" : "s"}` : null;
}

/** Withdrawals are marked paid a few seconds after they are requested. */
async function completeWithdrawals(db: Db): Promise<string | null> {
  const { data, error } = await db.rpc("complete_due_withdrawals");
  if (error) throw new Error(`complete_due_withdrawals: ${error.message}`);
  const count = Number(data ?? 0);
  return count > 0 ? `${count} withdrawal${count > 1 ? "s were" : " was"} sent` : null;
}

async function settleMatured(db: Db) {
  const { data } = await db
    .from("listings")
    .select("id, settlement_started_at")
    .eq("status", "in_progress")
    .lte("matures_at", new Date().toISOString());
  const rows = (data ?? []) as Row[];
  const results = await Promise.allSettled(rows.map((row) => rpc(db, "settle_listing", { p_listing_id: row.id })));
  // The first call on a matured project opens its settlement window. Later calls pay everyone out.
  const opened = results.filter((result, index) => result.status === "fulfilled" && !rows[index]!.settlement_started_at).length;
  const paid = results.filter((result) => result.status === "fulfilled" && Number(result.value) > 0).length;
  const parts = [
    opened > 0 ? `${opened} project${opened === 1 ? "" : "s"} matured and opened settlement` : null,
    paid > 0 ? `Settled ${paid} project${paid === 1 ? "" : "s"}, paying investors first come first served` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(". ") : null;
}

/** During settlement a demo business injects the profit it earned. Some cover everything, some fall short. */
async function botReconcile(db: Db, farmerIds: Set<string>) {
  const { data } = await db
    .from("listings")
    .select("id, title, farmer_id, pool_value, settlement_due, settlement_started_at, settlement_ends_at")
    .eq("status", "in_progress")
    .not("settlement_started_at", "is", null)
    .gt("settlement_ends_at", new Date().toISOString());
  const events: string[] = [];
  for (const row of ((data ?? []) as Row[]).filter((item) => farmerIds.has(item.farmer_id))) {
    const start = new Date(row.settlement_started_at).getTime();
    const end = new Date(row.settlement_ends_at).getTime();
    // Businesses take their time, then act before the window closes.
    if ((Date.now() - start) / Math.max(1, end - start) < 0.35) continue;
    const due = Number(row.settlement_due ?? 0);
    const coverage = hashFraction(row.id) < 0.25 ? 0.55 + hashFraction(`${row.id}x`) * 0.4 : 1;
    const target = due * coverage;
    const gap = target - Number(row.pool_value);
    if (gap < 1) continue;
    await rpc(db, "sim_reconcile", { p_listing_id: row.id, p_amount: Math.ceil(gap) });
    events.push(
      coverage < 1
        ? `"${row.title}" injected only ₦${Math.round(gap).toLocaleString("en-NG")} of the ₦${Math.round(due).toLocaleString("en-NG")} owed`
        : `"${row.title}" reconciled its accounts and injected ₦${Math.round(gap).toLocaleString("en-NG")}`
    );
  }
  return events.length > 0 ? events.join(". ") : null;
}

async function expireUnfilled(db: Db) {
  const { data } = await db
    .from("listings")
    .select("id")
    .eq("status", "active")
    .lte("funding_ends_at", new Date().toISOString());
  const results = await Promise.allSettled(
    ((data ?? []) as Row[]).map((row) => rpc(db, "expire_unfilled_listing", { p_listing_id: row.id }))
  );
  const done = results.filter((result) => result.status === "fulfilled").length;
  return done > 0 ? `${done} funding window${done === 1 ? "" : "s"} closed: funded projects started, empty ones closed` : null;
}

/** Keeps the demo moving: farmer listings are published shortly after submission. */
async function approvePending(db: Db) {
  if (process.env.SIM_AUTO_APPROVE === "false") return null;
  const cutoff = new Date(Date.now() - 30_000).toISOString();
  const { data } = await db
    .from("listings")
    .update({ status: "active" })
    .eq("status", "pending_review")
    .lte("created_at", cutoff)
    .select("id");
  const count = (data ?? []).length;
  return count > 0 ? `Published ${count} new opportunit${count === 1 ? "y" : "ies"}` : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Random events
// ─────────────────────────────────────────────────────────────────────────────

async function spawnListing(db: Db, farmers: Bot[], ignoreCap = false) {
  // Only count opportunities the simulation itself created, so demo listings never block new ones.
  const engineFarmers = farmers.filter((bot) => /^farmer\.bot/.test(bot.email));
  const pool = engineFarmers.length > 0 ? engineFarmers : farmers;
  let forceModel: "fixed_gain" | undefined;
  if (!ignoreCap) {
    const { count } = await db
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("status", "active")
      .in("farmer_id", pool.map((bot) => bot.id));
    if ((count ?? 0) >= MAX_OPEN_LISTINGS) return null;
  }
  // Always keep a few loan opportunities open, so lenders have somewhere to compete on rate.
  const { count: loanCount } = await db
    .from("listings")
    .select("id", { count: "exact", head: true })
    .eq("status", "active")
    .eq("funding_model", "fixed_gain");
  if ((loanCount ?? 0) < 4) forceModel = "fixed_gain";

  const farmer = pick(pool);
  const limits = await loadPlatformSettings(db);
  const { fundingWindowMinutes, ...draft } = makeListingDraft(limits, forceModel);
  const { error } = await db.from("listings").insert({
    ...draft,
    farmer_id: farmer.id,
    duration_months: 1,
    status: "active",
    funding_ends_at: new Date(Date.now() + fundingWindowMinutes * 60_000).toISOString(),
  });
  if (error) throw new Error(`new listing: ${error.message}`);
  return `${farmer.full_name} listed "${draft.title}"`;
}

async function botInvest(db: Db, investors: Bot[]) {
  const { data } = await db
    .from("listings")
    .select("id, title, farmer_id, funding_model, amount_requested, amount_raised, equity_offered, stake_sold, funding_ends_at, created_at, company_id")
    .eq("status", "active");
  const listings = ((data ?? []) as Row[]).filter((row) => {
    // Loans are bid on by lenders at their own rates, and company shares are bought as shares.
    if (row.funding_model === "fixed_gain" || row.company_id) return false;
    if (Number(row.amount_requested) - Number(row.amount_raised) < 1) return false;
    // An equity raise with no stake left to sell is finished, whatever money is still open.
    if (row.funding_model === "equity" && Number(row.equity_offered ?? 0) - Number(row.stake_sold ?? 0) < 0.5) return false;
    return true;
  });
  if (listings.length === 0) return null;

  // Bots lean towards projects that still need the most money and are closest to their deadline.
  const weighted = listings.map((row) => {
    const need = 1 - Number(row.amount_raised) / Number(row.amount_requested);
    const end = row.funding_ends_at ? new Date(row.funding_ends_at).getTime() : Date.now() + 600_000;
    const start = new Date(row.created_at).getTime();
    const used = Math.min(1, Math.max(0, (Date.now() - start) / Math.max(1, end - start)));
    return { row, weight: 0.2 + need * 2 + used };
  });
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = Math.random() * total;
  let listing = weighted[0]!.row;
  for (const entry of weighted) {
    roll -= entry.weight;
    if (roll <= 0) {
      listing = entry.row;
      break;
    }
  }

  const limits = await loadPlatformSettings(db);
  const requested = Number(listing.amount_requested);
  const remaining = requested - Number(listing.amount_raised);
  const cap = Math.round((requested * limits.max_investor_share_pct) / 100);
  const isEquity = listing.funding_model === "equity";
  const offered = Number(listing.equity_offered ?? 0);
  const stakeLeft = isEquity ? Math.max(0, offered - Number(listing.stake_sold ?? 0)) : 0;

  const { data: holders } = await db
    .from("investments")
    .select("investor_id, amount")
    .eq("listing_id", listing.id)
    .neq("status", "cancelled");
  const held = new Map<string, number>();
  for (const row of (holders ?? []) as Row[]) held.set(row.investor_id, (held.get(row.investor_id) ?? 0) + Number(row.amount));

  const candidates = investors.filter((bot) => bot.id !== listing.farmer_id && cap - (held.get(bot.id) ?? 0) >= 1000);
  if (candidates.length === 0) return null;
  const investor = pick(candidates);
  const allowance = cap - (held.get(investor.id) ?? 0);

  // A bot puts in 10% to 40% of the ask, never more than its own limit or what the raise still needs.
  const wanted = Math.max(1000, round(requested * between(0.1, 0.4), 1000));
  let amount = Math.min(wanted, allowance, remaining);
  let stake: number | undefined;

  if (isEquity && offered > 0) {
    // Fair price is the proportional stake. Some bots negotiate a slightly better or worse deal.
    const fair = (amount / requested) * offered;
    stake = Math.round(fair * (Math.random() < 0.45 ? between(0.8, 1.25) : 1) * 2) / 2;
    if (stake < 0.5) stake = 0.5;
    if (stake > stakeLeft) {
      // Only a smaller deal fits: buy exactly the stake that is left, at the same price per percent.
      stake = Math.floor(stakeLeft * 2) / 2;
      if (stake < 0.5) return null;
      amount = Math.min(amount, round((stake / offered) * requested, 1000) || amount);
    }
  }
  if (amount < 1000) return null;

  await topUpInvestors(db, [investor]);
  const taken = await rpc(db, "apply_investment", {
    p_listing_id: listing.id,
    p_investor_id: investor.id,
    p_amount: amount,
    p_debit: true,
    ...(stake !== undefined ? { p_stake: stake } : {}),
  });
  const done = Number(taken) >= remaining - 0.01;
  return `${investor.full_name} invested ₦${Math.round(Number(taken)).toLocaleString("en-NG")} in "${listing.title}"${stake !== undefined ? ` for a ${stake}% stake` : ""}${done ? " and completed the raise" : ""}`;
}

async function botRequestFunds(db: Db, farmerIds: Set<string>) {
  const { data } = await db
    .from("listings")
    .select("id, title, farmer_id, pool_value, matures_at, duration_minutes")
    .eq("status", "in_progress");
  const running = ((data ?? []) as Row[]).filter((row) => farmerIds.has(row.farmer_id) && Number(row.pool_value) >= 2000);
  if (running.length === 0) return null;

  const listing = pick(running);
  const votingMinutes = Number(listing.duration_minutes) <= 15 ? 1 : Math.ceil(between(1, 3));
  const left = new Date(listing.matures_at).getTime() - Date.now();
  if (left < votingMinutes * 60_000 + 20_000) return null;

  const { data: open } = await db
    .from("disbursement_requests")
    .select("id")
    .eq("listing_id", listing.id)
    .eq("status", "pending")
    .limit(1);
  if ((open ?? []).length > 0) return null;

  const { data: farmer } = await db
    .from("profiles")
    .select("bank_name, bank_account_number, bank_account_name")
    .eq("id", listing.farmer_id)
    .maybeSingle();
  const amount = Math.min(Number(listing.pool_value), Math.max(1000, round(Number(listing.pool_value) * between(0.08, 0.35), 100)));

  await rpc(db, "create_disbursement_request", {
    p_listing_id: listing.id,
    p_farmer_id: listing.farmer_id,
    p_amount: amount,
    p_purpose: pickPurpose(),
    p_bank_name: farmer?.bank_name ?? "Access Bank",
    p_bank_account_number: farmer?.bank_account_number ?? "0000000000",
    p_bank_account_name: farmer?.bank_account_name ?? "Demo Farmer",
    p_voting_minutes: votingMinutes,
  });
  return `Farmer asked for ₦${Math.round(amount).toLocaleString("en-NG")} on "${listing.title}"`;
}

async function botVote(db: Db, investorIds: Set<string>) {
  const { data } = await db
    .from("disbursement_requests")
    .select("id, listing_id, created_at, voting_ends_at")
    .eq("status", "pending")
    .gt("voting_ends_at", new Date().toISOString());
  const requests = (data ?? []) as Row[];
  if (requests.length === 0) return null;

  const request = pick(requests);
  const [{ data: holders }, { data: votes }] = await Promise.all([
    db.from("investments").select("investor_id").eq("listing_id", request.listing_id).eq("status", "active"),
    db.from("disbursement_votes").select("investor_id").eq("request_id", request.id),
  ]);
  const voted = new Set(((votes ?? []) as Row[]).map((row) => row.investor_id));
  const waiting = ((holders ?? []) as Row[])
    .map((row) => row.investor_id as string)
    .filter((id) => investorIds.has(id) && !voted.has(id));
  if (waiting.length === 0) return null;

  const start = new Date(request.created_at).getTime();
  const end = new Date(request.voting_ends_at).getTime();
  const late = (Date.now() - start) / Math.max(1, end - start) > 0.6;
  // Each proposal has its own appeal, so some pass comfortably and some fail.
  const appeal = 0.3 + hashFraction(request.id) * 0.6;

  let approve = 0;
  let reject = 0;
  await Promise.allSettled(
    waiting
      .filter(() => late || Math.random() < 0.6)
      .map(async (investorId) => {
        const yes = Math.random() < appeal;
        await rpc(db, "sim_cast_vote", {
          p_request_id: request.id,
          p_investor_id: investorId,
          p_vote: yes ? "approve" : "reject",
        });
        if (yes) approve += 1;
        else reject += 1;
      })
  );
  return approve + reject > 0 ? `Investors voted on a proposal (${approve} for, ${reject} against)` : null;
}

async function botProfit(db: Db, farmerIds: Set<string>) {
  const { data } = await db
    .from("listings")
    .select("id, title, farmer_id, amount_requested, pool_value, matures_at")
    .eq("status", "in_progress");
  const running = ((data ?? []) as Row[]).filter(
    (row) => farmerIds.has(row.farmer_id) && new Date(row.matures_at).getTime() - Date.now() > 5_000
  );
  if (running.length === 0) return null;

  const listing = pick(running);
  // Some projects trade well and some struggle: the same project keeps its temperament.
  const performance = 0.25 + hashFraction(listing.id) * 1.25;

  // Value goes down as well as up: struggling projects have bad stretches more often.
  const lossChance = Math.min(0.4, Math.max(0.06, 0.4 * (1.4 - performance)));
  if (Math.random() < lossChance && Number(listing.pool_value) >= 5000) {
    const loss = Math.max(1000, round(Number(listing.pool_value) * between(0.03, 0.14), 100));
    const lost = Number(await rpc(db, "apply_loss", { p_listing_id: listing.id, p_amount: loss }));
    return lost > 0 ? `"${listing.title}" had a weak stretch and lost ₦${Math.round(lost).toLocaleString("en-NG")} of value` : null;
  }

  if (Math.random() > performance / 1.5) return null;

  const amount = Math.max(1000, round(Number(listing.amount_requested) * between(0.03, 0.14) * performance, 100));
  await rpc(db, "apply_profit", { p_listing_id: listing.id, p_amount: amount, p_mint: true });
  return `"${listing.title}" earned ₦${Math.round(amount).toLocaleString("en-NG")} profit`;
}

// ─────────────────────────────────────────────────────────────────────────────
// The tick
// ─────────────────────────────────────────────────────────────────────────────

export type TickResult = { ran: boolean; reason?: string; events: string[]; errors: string[] };

let running = false;

export async function runTick(options: { minGapSeconds?: number } = {}): Promise<TickResult> {
  if (running) return { ran: false, reason: "busy", events: [], errors: [] };
  running = true;
  try {
    const db = admin();
    const acquired = await rpc(db, "sim_acquire_tick", { p_min_gap_seconds: options.minGapSeconds ?? 3 });
    if (!acquired) return { ran: false, reason: "paused or too soon", events: [], errors: [] };

    const { data: state } = await db.from("sim_state").select("intensity").eq("id", 1).maybeSingle();
    const intensity = (state?.intensity ?? "normal") as keyof typeof EVENTS_PER_TICK;
    const { bots, error: botError } = await ensureBots(db);
    if (bots.farmers.length === 0 || bots.investors.length === 0) {
      const reason = `No demo bots could be created${botError ? `: ${botError}` : ""}`;
      await db.from("sim_log").insert({ kind: "error", detail: reason });
      return { ran: false, reason, events: [], errors: [reason] };
    }
    if (botError && Math.random() < 0.2) {
      await db.from("sim_log").insert({ kind: "error", detail: `Some bots could not be created: ${botError}` });
    }
    const farmerIds = new Set(bots.farmers.map((bot) => bot.id));
    const investorIds = new Set(bots.investors.map((bot) => bot.id));

    const events: string[] = [];
    const errors: string[] = [];
    const collect = (results: PromiseSettledResult<string | null>[]) => {
      for (const result of results) {
        if (result.status === "fulfilled") {
          if (result.value) events.push(result.value);
        } else {
          const text = message(result.reason);
          // Races between concurrent bots are expected and harmless.
          if (!/fully funded|not open|closed|already|cannot be disbursed|matured|Insufficient|Only \d|DAO is only active|only changes while|settlement stage|absorb|available on the market|offering is closed|open for loan|own offering|Investor limit/i.test(text)) errors.push(text);
        }
      }
    };

    // Housekeeping first, all at once.
    collect(
      await Promise.allSettled([
        finalizeVotes(db),
        settleMatured(db),
        botReconcile(db, farmerIds),
        expireUnfilled(db),
        approvePending(db),
        repayDueLoans(db, farmerIds),
        botGoLive(db),
        completeWithdrawals(db),
        topUpInvestors(db, bots.investors).then(() => null),
      ])
    );

    // Then a random mix of events, also concurrent.
    const table: { weight: number; run: () => Promise<string | null> }[] = [
      { weight: 6, run: () => botInvest(db, bots.investors) },
      { weight: 3, run: () => spawnListing(db, bots.farmers) },
      { weight: 3, run: () => botRequestFunds(db, farmerIds) },
      { weight: 5, run: () => botVote(db, investorIds) },
      { weight: 3, run: () => botProfit(db, farmerIds) },
      { weight: 5, run: () => botLoanBid(db, bots.investors, farmerIds) },
      { weight: 2, run: () => botListShares(db, farmerIds) },
      { weight: 4, run: () => botBuyOffering(db, bots.investors) },
      { weight: 6, run: () => botTradeShares(db, bots.investors) },
      { weight: 4, run: () => botCompanyProfit(db) },
      { weight: 2, run: () => botVerifyCompany(db) },
    ];
    const total = table.reduce((sum, entry) => sum + entry.weight, 0);
    const chosen: (() => Promise<string | null>)[] = [];
    // Every tick the bots always put some money to work, so open raises keep filling.
    chosen.push(() => botInvest(db, bots.investors), () => botInvest(db, bots.investors), () => botInvest(db, bots.investors));
    // Loans keep getting bids, and the share market always has a few companies.
    chosen.push(() => botLoanBid(db, bots.investors, farmerIds), () => botTradeShares(db, bots.investors));
    const { count: companyCount } = await db.from("companies").select("id", { count: "exact", head: true });
    // Keep founding businesses until the market has a healthy number, then keep adding the odd one.
    if ((companyCount ?? 0) < 12) chosen.push(() => botRegisterCompany(db, bots.farmers, bots.investors));
    else if (Math.random() < 0.15) chosen.push(() => botRegisterCompany(db, bots.farmers, bots.investors));
    // And the market never runs dry: keep a healthy number of open raises.
    const { count: openRaises } = await db.from("listings").select("id", { count: "exact", head: true }).eq("status", "active");
    if ((openRaises ?? 0) < 8) chosen.push(() => spawnListing(db, bots.farmers), () => spawnListing(db, bots.farmers));
    for (let count = 0; count < EVENTS_PER_TICK[intensity]; count += 1) {
      let roll = Math.random() * total;
      for (const entry of table) {
        roll -= entry.weight;
        if (roll <= 0) {
          chosen.push(entry.run);
          break;
        }
      }
    }
    collect(await Promise.allSettled(chosen.map((run) => run())));

    // A log write that fails would hide everything, so say so on the server too.
    if (events.length > 0) {
      const { error } = await db.from("sim_log").insert(events.map((detail) => ({ kind: "event", detail })));
      if (error) console.error(`[sim] could not write the event log: ${error.message}`);
    }
    if (errors.length > 0) {
      const { error } = await db.from("sim_log").insert(errors.slice(0, 3).map((detail) => ({ kind: "error", detail })));
      if (error) console.error(`[sim] could not write the error log: ${error.message}`, errors.slice(0, 3));
    }
    // Demo accounts get a notification for everything they do. Nobody reads them, and they were most of the rows
    // in the database, so keep only the last half hour.
    if (Math.random() < 0.15) {
      const botIds = [...bots.farmers, ...bots.investors].map((bot) => bot.id);
      for (let start = 0; start < botIds.length; start += 80) {
        await db
          .from("notifications")
          .delete()
          .in("user_id", botIds.slice(start, start + 80))
          .lt("created_at", new Date(Date.now() - 30 * 60_000).toISOString());
      }
    }
    if (Math.random() < 0.02) {
      await db.from("sim_log").delete().lt("created_at", new Date(Date.now() - 2 * 3_600_000).toISOString());
      await db.from("platform_events").delete().lt("created_at", new Date(Date.now() - 12 * 3_600_000).toISOString());
    }

    return { ran: true, events, errors };
  } catch (error) {
    return { ran: false, reason: message(error), events: [], errors: [message(error)] };
  } finally {
    running = false;
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// Admin flood
// ─────────────────────────────────────────────────────────────────────────────

export type FloodRequest = { investors: number; farmers: number; listings: number };
export type FloodResult = { investors: number; farmers: number; listings: number; investments: number; errors: string[] };

function nextBotIndex(bots: Bot[]) {
  let highest = 0;
  for (const bot of bots) {
    const match = /bot(\d+)@/.exec(bot.email);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return highest + 1;
}

async function inBatches<T>(jobs: (() => Promise<T>)[], size: number) {
  const results: PromiseSettledResult<T>[] = [];
  for (let start = 0; start < jobs.length; start += size) {
    results.push(...(await Promise.allSettled(jobs.slice(start, start + size).map((job) => job()))));
  }
  return results;
}

/** Adds a burst of demo investors, farmers and opportunities, and has the investors start investing. */
export async function floodMarket(request: FloodRequest): Promise<FloodResult> {
  const db = admin();
  const errors: string[] = [];
  const existing = await loadBots(db, true);
  const startFarmer = nextBotIndex(existing.farmers);
  const startInvestor = nextBotIndex(existing.investors);

  const created = await inBatches(
    [
      ...Array.from({ length: request.farmers }, (_, offset) => () =>
        createBot(db, "farmer", startFarmer + offset, BOT_FARMER_NAMES[(startFarmer + offset) % BOT_FARMER_NAMES.length] as string)
      ),
      ...Array.from({ length: request.investors }, (_, offset) => () =>
        createBot(db, "investor", startInvestor + offset, BOT_INVESTOR_NAMES[(startInvestor + offset) % BOT_INVESTOR_NAMES.length] as string)
      ),
    ],
    5
  );
  for (const result of created) if (result.status === "rejected") errors.push(message(result.reason));

  const bots = await loadBots(db, true);
  if (bots.farmers.length === 0 || bots.investors.length === 0) {
    errors.push("No demo bots are available yet.");
    return { investors: 0, farmers: 0, listings: 0, investments: 0, errors };
  }
  await topUpInvestors(db, bots.investors);

  const spawned = await inBatches(
    Array.from({ length: request.listings }, () => () => spawnListing(db, bots.farmers, true)),
    6
  );
  const listings = spawned.filter((result) => result.status === "fulfilled" && result.value).length;
  for (const result of spawned) if (result.status === "rejected") errors.push(message(result.reason));

  const investAttempts = Math.min(60, Math.max(request.investors, listings) * 2);
  const invested = await inBatches(
    Array.from({ length: investAttempts }, () => () => botInvest(db, bots.investors)),
    8
  );
  const investments = invested.filter((result) => result.status === "fulfilled" && result.value).length;

  const summary = `Admin flood: +${request.farmers} farmers, +${request.investors} investors, ${listings} new opportunities, ${investments} investments`;
  await db.from("sim_log").insert({ kind: "event", detail: summary });
  return { investors: request.investors, farmers: request.farmers, listings, investments, errors: errors.slice(0, 3) };
}
