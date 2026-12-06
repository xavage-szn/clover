/**
 * Random material for the simulation: who the bots are, what their projects are called, and
 * what they say they need money for. Everything here is clearly demo content.
 */

export const BOT_FARMER_NAMES = [
  "Adaeze Nwosu", "Ibrahim Danjuma", "Folake Adebayo", "Chinedu Obi", "Zainab Lawal",
  "Tobi Ogunleye", "Hadiza Umar", "Emeka Nnadi", "Yetunde Bakare", "Samuel Ekong",
];

export const BOT_INVESTOR_NAMES = [
  "Kelechi Anozie", "Bisi Alabi", "Garba Sani", "Ife Olawale", "Nkem Okeke",
  "Tari Brown", "Aminu Yakubu", "Sola Fashola", "Obinna Eze", "Rukky Salami",
  "Dayo Coker", "Halima Bashir",
];

const CROPS = [
  { word: "Maize", category: "Crop Farming" },
  { word: "Cassava", category: "Crop Farming" },
  { word: "Rice", category: "Crop Farming" },
  { word: "Tomato", category: "Horticulture" },
  { word: "Pepper", category: "Horticulture" },
  { word: "Catfish", category: "Aquaculture" },
  { word: "Tilapia", category: "Aquaculture" },
  { word: "Broiler", category: "Poultry" },
  { word: "Layer Hen", category: "Poultry" },
  { word: "Goat", category: "Livestock" },
  { word: "Honey", category: "Apiculture" },
  { word: "Palm Oil", category: "Agro Processing" },
  { word: "Yam", category: "Crop Farming" },
  { word: "Cocoa", category: "Crop Farming" },
];

const PROJECT_KINDS = [
  "Expansion", "Fast Cycle", "Co-op Scale-Up", "Harvest Boost", "Processing Line",
  "Irrigation Upgrade", "Storage Build", "Seasonal Run", "Breeding Programme", "Market Supply Deal",
];

const PLACES = [
  "Zaria, Kaduna", "Ibadan, Oyo", "Makurdi, Benue", "Abeokuta, Ogun", "Jos, Plateau",
  "Ilorin, Kwara", "Enugu, Enugu", "Akure, Ondo", "Kano, Kano", "Epe, Lagos", "Bida, Niger", "Ikot Ekpene, Akwa Ibom",
];

const PURPOSES = [
  "Buy improved seed and fertiliser for the next planting cycle.",
  "Pay for feed and veterinary care for the current stock.",
  "Repair and extend the irrigation channels before the dry spell.",
  "Hire seasonal workers for harvest and post-harvest handling.",
  "Purchase packaging and transport to reach the city market.",
  "Install a small cold room to cut spoilage after harvest.",
  "Buy a second-hand grinder and drying racks for processing.",
  "Cover electricity and fuel for the pumping and processing run.",
  "Pay the deposit on a bulk offtake contract with a local buyer.",
  "Replace damaged equipment that is slowing the weekly output.",
];

export const FUNDING_WEIGHTS = [
  { model: "shares" as const, weight: 40 },
  { model: "equity" as const, weight: 30 },
  { model: "fixed_gain" as const, weight: 30 },
];

/** Short projects are common so the full cycle is visible quickly. */
export const RUNTIME_WEIGHTS = [
  { minutes: 2, weight: 18 },
  { minutes: 3, weight: 16 },
  { minutes: 5, weight: 20 },
  { minutes: 7, weight: 14 },
  { minutes: 9, weight: 12 },
  { minutes: 10, weight: 14 },
  { minutes: 15, weight: 14 },
  { minutes: 30, weight: 8 },
  { minutes: 60, weight: 6 },
  { minutes: 360, weight: 3 },
  { minutes: 1440, weight: 2 },
];

export const REQUEST_SIZES = [100_000, 150_000, 250_000, 400_000, 500_000, 800_000, 1_200_000];

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T;
}

export function weighted<T extends { weight: number }>(items: readonly T[]): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * total;
  for (const item of items) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return items[items.length - 1] as T;
}

export function between(min: number, max: number) {
  return min + Math.random() * (max - min);
}

export function pickPurpose() {
  return pick(PURPOSES);
}

/** Stable 0 to 1 value from an id, so one project keeps the same temperament. */
export function hashFraction(id: string) {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  return (hash % 1000) / 1000;
}

type Limits = { min_runtime_minutes: number; max_runtime_minutes: number; min_funding_minutes: number; max_funding_minutes: number };

/** A runtime inside the admin's limits, leaning towards the common short ones when they fit. */
function runtimeWithin(limits: Limits) {
  const fitting = RUNTIME_WEIGHTS.filter(
    (entry) => entry.minutes >= limits.min_runtime_minutes && entry.minutes <= limits.max_runtime_minutes
  );
  if (fitting.length > 0) return weighted(fitting).minutes;
  return Math.round(between(limits.min_runtime_minutes, limits.max_runtime_minutes));
}

export function makeListingDraft(limits?: Limits, forceModel?: "shares" | "equity" | "fixed_gain") {
  const crop = pick(CROPS);
  const kind = pick(PROJECT_KINDS);
  const place = pick(PLACES);
  const model = forceModel ?? weighted(FUNDING_WEIGHTS).model;
  const minutes = limits ? runtimeWithin(limits) : weighted(RUNTIME_WEIGHTS).minutes;
  const amount = pick(REQUEST_SIZES);
  // Every raise gets the full funding window, so bots have the whole time to fill it.
  const fundingWindow = limits ? limits.max_funding_minutes : 10;

  return {
    title: `${crop.word} ${kind} in ${place.split(",")[0]}`,
    description:
      `A ${crop.category.toLowerCase()} project in ${place}. The farm is raising ₦${amount.toLocaleString("en-NG")} ` +
      `to run a ${minutes < 60 ? `${minutes}-minute` : `${minutes / 60}-hour`} demo cycle on Clover's accelerated clock. ` +
      "This is a simulated opportunity created by a demo farmer for testing.",
    category: crop.category,
    location: place,
    funding_model: model,
    amount_requested: amount,
    // For equity this is the whole stake on offer for the ask, for example "40% for ₦100,000".
    equity_offered: model === "equity" ? Math.round(between(20, 45) * 2) / 2 : null,
    fixed_gain_rate: model === "fixed_gain" ? Math.round(between(6, 18) * 2) / 2 : null,
    share_price: model === "shares" ? pick([500, 1000, 2500]) : 1000,
    duration_minutes: minutes,
    fundingWindowMinutes: fundingWindow,
  };
}
