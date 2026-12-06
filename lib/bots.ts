/**
 * Bot farmers: the demo farmers behind the seeded opportunities. They negotiate automatically.
 * This file holds who is a bot, how a bot decides, and how it words its reply. It has no
 * server-only imports, so the label helpers can be used anywhere.
 */

export const BOT_EMAIL_DOMAIN = "@demo.clover.app";

export function isBotEmail(email: string | null | undefined) {
  return Boolean(email && email.toLowerCase().endsWith(BOT_EMAIL_DOMAIN));
}

/** Replaces a joined farmer profile's email with an is_bot flag, so emails never reach the browser. */
export function withBotFlag<T extends { profiles: (Record<string, unknown> & { email?: string | null }) | null }>(row: T) {
  if (!row.profiles) return row;
  const { email, ...rest } = row.profiles;
  return { ...row, profiles: { ...rest, is_bot: isBotEmail(email) } };
}

// ─────────────────────────────────────────────────────────────────────────────
// Reading the investor's message
// ─────────────────────────────────────────────────────────────────────────────

export type MessageSignals = {
  greeting: boolean;
  thanks: boolean;
  polite: boolean;
  question: boolean;
  haggle: boolean;
  urgent: boolean;
  serious: boolean;
  rude: boolean;
};

export function readMessage(message: string): MessageSignals {
  const m = ` ${message.toLowerCase()} `;
  const has = (pattern: RegExp) => pattern.test(m);
  return {
    greeting: has(/\b(hi|hello|hey|good (morning|afternoon|evening)|dear|greetings)\b/),
    thanks: has(/\b(thanks|thank you|appreciate|grateful)\b/),
    polite: has(/\b(please|kindly|would you|could you|hope|respectfully)\b/),
    question: m.includes("?") || has(/\b(why|how|when|what|can you|could you|do you)\b/),
    haggle: has(/\b(lower|reduce|discount|less|cheaper|better (terms|deal)|negotiat|improve|flexib)/),
    urgent: has(/\b(urgent|asap|quick|quickly|today|immediately|right now|soon)\b/),
    serious: has(/\b(long.?term|partner|committed|serious|genuine|support you)\b/),
    rude: has(/\b(stupid|useless|scam|nonsense|idiot|fool|rubbish|waste of|shut up|garbage)\b/),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Approval rules
// ─────────────────────────────────────────────────────────────────────────────

export type NegotiationInput = {
  listing: {
    title: string;
    funding_model: "equity" | "fixed_gain" | "shares";
    amount_requested: number;
    amount_raised: number;
    equity_offered: number | null;
    fixed_gain_rate: number | null;
    duration_months: number;
  };
  offer: {
    amount: number;
    equity_offered: number | null;
    fixed_gain_rate: number | null;
    duration_months: number;
  };
  investorName: string;
  investorMessage: string;
  /** How many times this farmer has already replied in the thread. */
  round: number;
  /** Stable per listing, so the same farmer keeps the same temperament. */
  mood: number;
};

export type BotDecision =
  | { action: "accept"; message: string }
  | { action: "reject"; message: string }
  | {
      action: "counter";
      message: string;
      /** The amount the farmer proposes. Equal to the investor's amount unless it needed adjusting. */
      amount: number;
      equity: number | null;
      fixedGain: number | null;
      duration: number;
    };

const MAX_COUNTER_ROUNDS = 3;

export function moodFromId(id: string) {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  return (hash % 7) / 100; // 0 to 0.06
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const roundHalf = (value: number) => Math.round(value * 2) / 2;
const naira = (value: number) => `₦${Math.round(value).toLocaleString("en-NG")}`;

function termsText(listingModel: "equity" | "fixed_gain" | "shares", equity: number | null, fixed: number | null, _months: number) {
  if (listingModel === "shares") return "shares at the listed price, with dividends from profit";
  if (listingModel === "equity") return equity !== null ? `${round1(equity)}% equity` : "an equity stake";
  return fixed !== null ? `a ${round1(fixed)}% loan gain` : "a fixed loan gain";
}

/** How far above what the farmer listed the investor is asking, as a fraction. 0 means at or below. */
function demandGap({ listing, offer }: NegotiationInput) {
  const gaps: number[] = [0];
  if (listing.funding_model === "equity" && listing.equity_offered && offer.equity_offered !== null) {
    gaps.push((offer.equity_offered - listing.equity_offered) / listing.equity_offered);
  }
  if (listing.funding_model === "fixed_gain" && listing.fixed_gain_rate && offer.fixed_gain_rate !== null) {
    gaps.push((offer.fixed_gain_rate - listing.fixed_gain_rate) / listing.fixed_gain_rate);
  }
  // Funding for much less time than the farm needs is also a cost to the farmer.
  if (offer.duration_months < listing.duration_months * 0.7) {
    gaps.push((listing.duration_months - offer.duration_months) / listing.duration_months);
  }
  return Math.max(...gaps);
}

export function decide(input: NegotiationInput): BotDecision {
  const { listing, offer, round, mood } = input;
  const signals = readMessage(input.investorMessage);
  const tone = pickTone();
  const first = input.investorName.split(" ")[0] || "there";
  const remaining = Math.max(0, listing.amount_requested - listing.amount_raised);
  const floor = Math.max(1000, Math.round(listing.amount_requested * 0.03));

  const base: Ctx = {
    name: first,
    title: listing.title,
    amount: naira(offer.amount),
    floor: naira(floor),
    remaining: naira(remaining),
    ask: termsText(listing.funding_model, offer.equity_offered, offer.fixed_gain_rate, offer.duration_months),
    listed: termsText(listing.funding_model, listing.equity_offered, listing.fixed_gain_rate, listing.duration_months),
    counter: "",
  };

  const say = (kind: Kind, ctx: Ctx = base) => compose(tone, kind, ctx, signals);

  if (signals.rude) return { action: "reject", message: say("rejectRude") };

  // Nothing left to fund: nothing to adjust either.
  if (remaining < 1000) return { action: "reject", message: say("rejectFunded") };

  // The farmer would rather adjust the cheque than turn it away: trim it to what the farm still
  // needs, or ask for the minimum worth the paperwork.
  const roundDown = (value: number) => Math.floor(value / 1000) * 1000;
  const roundUp = (value: number) => Math.ceil(value / 1000) * 1000;
  let newAmount = offer.amount;
  let amountKind: Kind | null = null;
  if (offer.amount > remaining + 0.01) {
    newAmount = roundDown(remaining);
    amountKind = "amountOver";
  } else if (offer.amount < floor) {
    newAmount = Math.min(roundUp(floor), roundDown(remaining));
    amountKind = "amountLow";
  }

  // The terms. A friendly, serious investor gets a little more room.
  const goodwill = (signals.polite ? 0.02 : 0) + (signals.thanks ? 0.02 : 0) + (signals.serious ? 0.03 : 0);
  const tolerance = 0.05 + mood + goodwill;
  const gap = demandGap(input);
  const termsOk = gap <= tolerance;
  const termsNear = gap <= tolerance * 5;

  // Each round the farmer moves further towards the investor, starting from halfway.
  // A request far outside the listing is first answered with the listed terms.
  const share = termsNear ? Math.min(0.9, 0.5 + 0.15 * round) : 0;
  const equity =
    listing.funding_model === "equity" && listing.equity_offered && offer.equity_offered !== null
      ? roundHalf(listing.equity_offered + (offer.equity_offered - listing.equity_offered) * share)
      : offer.equity_offered;
  const fixedGain =
    listing.funding_model === "fixed_gain" && listing.fixed_gain_rate && offer.fixed_gain_rate !== null
      ? roundHalf(listing.fixed_gain_rate + (offer.fixed_gain_rate - listing.fixed_gain_rate) * share)
      : offer.fixed_gain_rate;
  const duration =
    offer.duration_months < listing.duration_months * 0.7
      ? Math.round(listing.duration_months + (offer.duration_months - listing.duration_months) * share)
      : offer.duration_months;
  const counterTerms = termsText(listing.funding_model, equity, fixedGain, duration);

  const counter = (amount: number, message: string): BotDecision => ({
    action: "counter",
    amount,
    equity: termsOk && amountKind ? offer.equity_offered : equity,
    fixedGain: termsOk && amountKind ? offer.fixed_gain_rate : fixedGain,
    duration: termsOk && amountKind ? offer.duration_months : duration,
    message: message + (round > 0 ? ` ${pick(MOVED_NOTES)}` : ""),
  });

  if (amountKind) {
    // An investor who keeps insisting on an amount the farm cannot take is eventually declined.
    if (round > MAX_COUNTER_ROUNDS) {
      return { action: "reject", message: say(amountKind === "amountOver" ? "rejectOver" : "rejectLow") };
    }
    const ctx: Ctx = { ...base, newAmount: naira(newAmount), counter: counterTerms };
    const termsClause = termsOk
      ? pick([` The terms you suggested (${base.ask}) work for me.`, ` I'm happy with your terms of ${base.ask}.`])
      : ` On the terms, I can do ${counterTerms}.`;
    return counter(newAmount, say(amountKind, ctx) + termsClause);
  }

  if (termsOk) return { action: "accept", message: say("accept") };

  if (round >= MAX_COUNTER_ROUNDS) {
    // After several rounds the farmer either gives in or walks away.
    return termsNear
      ? { action: "accept", message: say("acceptReluctant") }
      : { action: "reject", message: say("rejectTerms") };
  }

  if (termsNear || round < 2) {
    const message = say("counter", { ...base, counter: counterTerms });
    return counter(offer.amount, termsNear ? message : `${message} ${pick(FIRM_NOTES)}`);
  }

  return { action: "reject", message: say("rejectTerms") };
}

// ─────────────────────────────────────────────────────────────────────────────
// Wording
// ─────────────────────────────────────────────────────────────────────────────

type Tone = "warm" | "formal" | "casual" | "brisk";
type Kind =
  | "accept"
  | "acceptReluctant"
  | "counter"
  | "amountOver"
  | "amountLow"
  | "rejectFunded"
  | "rejectLow"
  | "rejectOver"
  | "rejectTerms"
  | "rejectRude";
type Ctx = {
  name: string;
  title: string;
  amount: string;
  floor: string;
  remaining: string;
  newAmount?: string;
  ask: string;
  listed: string;
  counter: string;
};

const FIRM_NOTES = [
  "Those are the terms I listed, and they are what the farm needs.",
  "That is where my listing stands.",
  "I would like to stay close to what I listed.",
];

const MOVED_NOTES = [
  "That already moves me closer to you than before.",
  "I have stretched from where I started, so it is a real step towards you.",
  "Every round I come a little closer, as you can see.",
];

const TONES: Tone[] = ["warm", "formal", "casual", "brisk"];
const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)] as T;
const pickTone = () => pick(TONES);

const BODY: Record<Kind, Record<Tone, string[]>> = {
  accept: {
    warm: [
      "I'm happy to accept {amount} on {ask}. Thank you for believing in the farm!",
      "That works for me, {name}. {amount} on {ask} is a deal. I'm excited to get started.",
    ],
    formal: [
      "I am pleased to accept your offer of {amount} on {ask}. I look forward to working with you.",
      "Your proposal of {amount} on {ask} is acceptable to me. Consider it agreed.",
    ],
    casual: [
      "Sounds good, {amount} on {ask} works. Let's do it!",
      "Yep, I'm in. {amount} on {ask} is fine by me.",
    ],
    brisk: ["Accepted: {amount}, {ask}.", "Deal. {amount} on {ask}. Thanks."],
  },
  acceptReluctant: {
    warm: [
      "We've gone back and forth a bit, but I'd like to make this work. I'll accept {amount} on {ask}.",
      "Alright {name}, I can stretch to {ask} for {amount}. Let's move forward together.",
    ],
    formal: [
      "After careful consideration I will accept {amount} on {ask}, though it is at the edge of what the farm can offer.",
    ],
    casual: ["Okay okay, you've worn me down. {amount} on {ask}, I'm in."],
    brisk: ["Fine. I accept {amount} on {ask}."],
  },
  counter: {
    warm: [
      "Thanks for the offer, {name}. {ask} is a bit steep for the farm. Could we meet in the middle at {counter}?",
      "I really like where this is going. To make the numbers work for me, can we do {counter} instead of {ask}?",
    ],
    formal: [
      "Thank you for your proposal. I am unable to accept {ask}. I would be willing to proceed on {counter}.",
      "I appreciate your interest. A fair compromise for both of us would be {counter}.",
    ],
    casual: [
      "Hmm, {ask} is a little too much for me. How about {counter}?",
      "Close, but not quite. Can you do {counter}? Then we're good.",
    ],
    brisk: ["{ask} is too high. My counter: {counter}.", "Not at {ask}. I can do {counter}."],
  },
  amountOver: {
    warm: [
      "{title} only needs {remaining} more, so I can take up to {newAmount} from you instead of {amount}.",
      "That's very generous, {name}! The round only has {remaining} left, so could we settle on {newAmount}?",
    ],
    formal: [
      "The farm requires only {remaining} to complete this round. I would propose {newAmount} rather than {amount}.",
      "Your offer of {amount} exceeds the remaining requirement of {remaining}. May I suggest {newAmount}?",
    ],
    casual: [
      "Ha, that's more than we need! Only {remaining} left, so how about {newAmount}?",
      "We're nearly full, only {remaining} to go. Can you do {newAmount} instead of {amount}?",
    ],
    brisk: [
      "Only {remaining} left. I can take {newAmount}, not {amount}.",
      "{amount} is over what's needed. Make it {newAmount}.",
    ],
  },
  amountLow: {
    warm: [
      "Thank you for the interest, {name}! To make this worth setting up, could you go up to {newAmount}? {amount} is a little under what I need.",
      "I appreciate the offer. Could we make it {newAmount}? That's the smallest cheque that really helps the farm.",
    ],
    formal: [
      "{amount} falls below the minimum of {floor} for this opportunity. I would propose {newAmount}.",
      "To proceed, the investment would need to be at least {floor}. Would {newAmount} be acceptable?",
    ],
    casual: [
      "That's a bit small for us. Could you stretch to {newAmount}?",
      "Little light on the amount, {amount}. Any chance you can do {newAmount}?",
    ],
    brisk: [
      "{amount} is too small. I need {newAmount}.",
      "Minimum is {floor}. Can you do {newAmount}?",
    ],
  },
  rejectFunded: {
    warm: ["Thank you so much, {name}! Sadly {title} is now almost fully funded, so there's nothing left for me to take. Please look at my other listings!"],
    formal: ["Thank you for your interest. {title} is now fully subscribed, so I am unable to proceed. Kind regards."],
    casual: ["Ah, so close! {title} just filled up, so I can't take any more. Have a look at the other farms!"],
    brisk: ["{title} is fully funded. Nothing left to take."],
  },
  rejectLow: {
    warm: [
      "I appreciate the interest, {name}, but {amount} is below the {floor} minimum I can take on for this project. You're very welcome to send a new offer at {floor} or more.",
    ],
    formal: [
      "Thank you for your offer. Unfortunately {amount} is below the minimum of {floor} for \"{title}\", so I must decline. You may submit a new offer above that amount.",
    ],
    casual: ["Thanks, but {amount} is under my {floor} minimum, so I can't take it. Send a bigger one and we'll talk!"],
    brisk: ["Declined. {amount} is below the {floor} minimum."],
  },
  rejectOver: {
    warm: [
      "Thank you so much, {name}! The farm only needs {remaining} more, so I can't take {amount}. You're welcome to send a new offer for {remaining} or less.",
    ],
    formal: [
      "I appreciate your generosity, but only {remaining} remains to be funded, which is less than {amount}. I must decline; a new offer within that amount would be welcome.",
    ],
    casual: ["Wow, thanks! But we only need {remaining} more, so {amount} is too much. Try again with {remaining} or less?"],
    brisk: ["Declined. Only {remaining} is still open, and your offer is {amount}."],
  },
  rejectTerms: {
    warm: [
      "I've really enjoyed talking, {name}, but {ask} is more than the farm can give, and we couldn't land in the middle. I'll have to say no this time. Thank you for your time.",
      "Sorry, {name}. I can't go as far as {ask} (I listed {listed}). Wishing you the best, and the door is open for a fresh offer.",
    ],
    formal: [
      "After due consideration I must decline. The terms requested ({ask}) exceed what the farm can offer against {listed}. Thank you for your time.",
    ],
    casual: ["Sorry, {ask} is just too much compared to the {listed} I listed. I'll pass this time. Thanks though!"],
    brisk: ["Rejected. {ask} is outside what I can offer ({listed})."],
  },
  rejectRude: {
    warm: ["I'd like to keep this friendly and respectful, {name}. I'm going to decline this offer for now."],
    formal: ["I do not find that tone acceptable, and so I decline this offer."],
    casual: ["That wasn't very nice. I'm going to pass on this one."],
    brisk: ["Declined. Please keep it respectful."],
  },
};

function fill(template: string, ctx: Ctx) {
  return template.replace(/\{(\w+)\}/g, (_, key: keyof Ctx) => ctx[key] ?? "");
}

function opener(tone: Tone, ctx: Ctx, signals: MessageSignals, bodyUsesName: boolean) {
  if (signals.rude) return "";
  const lines: string[] = [];
  const who = bodyUsesName ? "" : ` ${ctx.name}`;
  if (signals.greeting) {
    lines.push(
      pick(
        tone === "formal"
          ? [`Good day${who}.`, `Hello${who}.`]
          : tone === "brisk"
            ? [`Hi${who}.`]
            : tone === "casual"
              ? [`Hey${who}!`, `Hi${who}!`]
              : [`Hello${who}!`, `Hi${who}, good to hear from you!`]
      )
    );
  }
  // One extra acknowledgement of what the investor said, in order of importance.
  if (signals.thanks) {
    lines.push(pick(tone === "formal" ? ["You are most welcome."] : tone === "brisk" ? ["Noted, thanks."] : ["You're welcome!", "Glad to hear that."]));
  } else if (signals.haggle) {
    lines.push(pick(tone === "formal" ? ["I note your request on price."] : ["I hear you on the price.", "I know you're looking for a better deal."]));
  } else if (signals.urgent) {
    lines.push(pick(tone === "brisk" ? ["I'll answer quickly."] : ["I understand you'd like to move quickly."]));
  } else if (signals.serious) {
    lines.push(pick(["Good to know you're in this for the long run.", "I appreciate that you're serious about this."]));
  } else if (signals.question && lines.length === 0) {
    lines.push(pick(["Good question.", "Happy to explain."]));
  }
  return lines.join(" ");
}

const CLOSERS: Record<Tone, string[]> = {
  warm: ["", "", "Looking forward to growing this together.", "Thank you again!"],
  formal: ["", "Kind regards.", ""],
  casual: ["", "", "Cheers!", "Talk soon."],
  brisk: ["", "", ""],
};

function compose(tone: Tone, kind: Kind, ctx: Ctx, signals: MessageSignals) {
  const template = pick(BODY[kind][tone]);
  const body = fill(template, ctx);
  const closer = kind === "rejectRude" ? "" : pick(CLOSERS[tone]);
  return [opener(tone, ctx, signals, template.includes("{name}")), body, closer].filter(Boolean).join(" ");
}
