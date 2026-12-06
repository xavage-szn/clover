import type { FundingModel, ListingWithFarmer } from "@/lib/types";
import { demoUuid } from "@/lib/mock/demo-ids";

/**
 * Demo-only stubs that fill the Explore page. They are illustrative placeholders,
 * not real businesses, farmers or returns, and cannot receive offers.
 */
export const DEMO_LISTING_PREFIX = "demo-explore-";

type Seed = {
  title: string;
  category: string;
  state: string;
  city: string;
  farmer: string;
  blurb: string;
  model: FundingModel;
  rate: number;
  months: number;
  target: number;
  progress: number;
};

const SEEDS: Seed[] = [
  { title: "Maize Irrigation Expansion", category: "Crop Farming", state: "Kaduna", city: "Zaria", farmer: "Ada Okafor", blurb: "Drip irrigation and storage for 40 hectares of maize ahead of the dry season.", model: "equity", rate: 14, months: 18, target: 2_400_000, progress: 62 },
  { title: "Layer Poultry Scale-Up", category: "Poultry", state: "Oyo", city: "Ibadan", farmer: "Bola Adewale", blurb: "Adding 2,000 laying hens and a cold room to supply eggs to schools and markets.", model: "fixed_gain", rate: 16, months: 12, target: 3_500_000, progress: 85 },
  { title: "Greenhouse Tomato Cycle", category: "Horticulture", state: "Kano", city: "Kano", farmer: "Musa Ibrahim", blurb: "Four greenhouse cycles with a 45-day harvest and signed local offtake.", model: "fixed_gain", rate: 12, months: 6, target: 1_200_000, progress: 65 },
  { title: "Catfish Pond Recirculation", category: "Aquaculture", state: "Lagos", city: "Epe", farmer: "Chidi Nwosu", blurb: "Recirculating water system and feed partnership for 12 catfish ponds.", model: "equity", rate: 18, months: 14, target: 2_800_000, progress: 40 },
  { title: "Cassava Flour Processing Line", category: "Agro Processing", state: "Benue", city: "Makurdi", farmer: "Grace Terkimbi", blurb: "Mechanised grating and drying line for cassava flour and garri.", model: "equity", rate: 25, months: 24, target: 4_000_000, progress: 91 },
  { title: "Plateau Honey Collective", category: "Apiculture", state: "Plateau", city: "Jos", farmer: "Dauda Gyang", blurb: "300 new hives and a small honey-processing room with export-grade packaging.", model: "equity", rate: 10, months: 9, target: 900_000, progress: 30 },
  { title: "Rice Paddy Mechanisation", category: "Farm Equipment", state: "Ebonyi", city: "Abakaliki", farmer: "Emeka Okoro", blurb: "A shared power tiller and thresher serving 60 smallholder rice farmers.", model: "fixed_gain", rate: 15, months: 12, target: 3_100_000, progress: 54 },
  { title: "Goat Breeding Programme", category: "Livestock", state: "Sokoto", city: "Sokoto", farmer: "Aisha Bello", blurb: "Improved West African Dwarf breeding stock with veterinary support.", model: "equity", rate: 12, months: 15, target: 1_800_000, progress: 47 },
  { title: "Pineapple Orchard Renewal", category: "Horticulture", state: "Ogun", city: "Ijebu-Ode", farmer: "Femi Balogun", blurb: "Replanting 8 hectares with MD2 pineapple for juice processors.", model: "fixed_gain", rate: 14, months: 16, target: 2_200_000, progress: 72 },
  { title: "Cocoa Farm Rehabilitation", category: "Crop Farming", state: "Ondo", city: "Akure", farmer: "Segun Adeyemi", blurb: "Pruning, shade management and new seedlings across an ageing cocoa plantation.", model: "equity", rate: 20, months: 30, target: 5_000_000, progress: 33 },
  { title: "Broiler Fast-Cycle Houses", category: "Poultry", state: "Ogun", city: "Abeokuta", farmer: "Kemi Oladipo", blurb: "Two new broiler houses running six-week cycles for restaurant clients.", model: "fixed_gain", rate: 13, months: 8, target: 1_500_000, progress: 78 },
  { title: "Yam Seed Multiplication", category: "Crop Farming", state: "Niger", city: "Bida", farmer: "Yakubu Sani", blurb: "Minisett technique to multiply certified yam seed for neighbouring farms.", model: "equity", rate: 13, months: 12, target: 1_600_000, progress: 22 },
  { title: "Tilapia Cage Culture", category: "Aquaculture", state: "Kwara", city: "Ilorin", farmer: "Halima Yusuf", blurb: "Floating cages on a reservoir with a hatchery agreement for fingerlings.", model: "fixed_gain", rate: 17, months: 10, target: 2_000_000, progress: 58 },
  { title: "Cashew Nut Shelling Unit", category: "Agro Processing", state: "Enugu", city: "Nsukka", farmer: "Ifeanyi Eze", blurb: "Semi-automatic shelling and grading to move from raw nuts to kernels.", model: "equity", rate: 22, months: 20, target: 3_700_000, progress: 49 },
  { title: "Dairy Cow Milk Collection", category: "Livestock", state: "Kaduna", city: "Kachia", farmer: "Abdullahi Garba", blurb: "A chilling tank and collection route for 80 pastoral dairy households.", model: "fixed_gain", rate: 14, months: 18, target: 2_600_000, progress: 66 },
  { title: "Moringa Powder Start-Up", category: "Agro Processing", state: "Gombe", city: "Gombe", farmer: "Hauwa Musa", blurb: "Drying and milling moringa leaves into powder for health-food retailers.", model: "equity", rate: 15, months: 11, target: 950_000, progress: 38 },
  { title: "Palm Oil Mill Upgrade", category: "Agro Processing", state: "Edo", city: "Benin City", farmer: "Osas Igbinedion", blurb: "Replacing a hand-press with a hydraulic mill to raise oil extraction rates.", model: "fixed_gain", rate: 18, months: 14, target: 4_400_000, progress: 81 },
  { title: "Sweet Potato Cold Storage", category: "Crop Farming", state: "Katsina", city: "Daura", farmer: "Zainab Lawal", blurb: "Solar-powered storage to cut post-harvest loss for orange-flesh sweet potato.", model: "equity", rate: 11, months: 13, target: 1_700_000, progress: 27 },
  { title: "Fish Smoking Kilns", category: "Agro Processing", state: "Delta", city: "Warri", farmer: "Tamuno Briggs", blurb: "Energy-efficient kilns that extend the shelf life of smoked catfish.", model: "fixed_gain", rate: 12, months: 7, target: 800_000, progress: 90 },
  { title: "Ginger Export Packhouse", category: "Crop Farming", state: "Kaduna", city: "Kafanchan", farmer: "Philip Dogo", blurb: "Washing, drying and packing line for export-grade split ginger.", model: "equity", rate: 19, months: 22, target: 3_900_000, progress: 44 },
  { title: "Mushroom Growing Rooms", category: "Horticulture", state: "Lagos", city: "Ikorodu", farmer: "Nneka Obi", blurb: "Climate-controlled rooms producing oyster mushrooms for city supermarkets.", model: "fixed_gain", rate: 15, months: 9, target: 1_100_000, progress: 70 },
  { title: "Sheep Fattening Pens", category: "Livestock", state: "Bauchi", city: "Azare", farmer: "Ibrahim Danjuma", blurb: "Feedlot pens timed to the festive-season demand for rams.", model: "fixed_gain", rate: 20, months: 5, target: 1_300_000, progress: 95 },
  { title: "Soybean Oil Pressing", category: "Agro Processing", state: "Benue", city: "Gboko", farmer: "Mimidoo Tor", blurb: "Cold-press equipment for soybean oil and high-protein cake for feed mills.", model: "equity", rate: 16, months: 18, target: 2_900_000, progress: 36 },
  { title: "Beekeeping Training Farm", category: "Apiculture", state: "Cross River", city: "Ikom", farmer: "Etim Asuquo", blurb: "A demonstration apiary and training programme for 120 youth beekeepers.", model: "equity", rate: 9, months: 12, target: 700_000, progress: 52 },
  { title: "Sorghum Seed Cooperative", category: "Crop Farming", state: "Borno", city: "Maiduguri", farmer: "Kyari Modu", blurb: "Seed cleaning and storage for a returning farmers' cooperative.", model: "fixed_gain", rate: 13, months: 12, target: 1_450_000, progress: 25 },
  { title: "Cooperative Tractor Hire", category: "Farm Equipment", state: "Nasarawa", city: "Lafia", farmer: "Joseph Audu", blurb: "Two tractors and implements rented out by the day to smallholders.", model: "fixed_gain", rate: 17, months: 24, target: 6_000_000, progress: 59 },
  { title: "Plantain Chips Kitchen", category: "Agro Processing", state: "Osun", city: "Ile-Ife", farmer: "Funke Ajayi", blurb: "Hygienic frying and packing line for plantain chips sold in retail chains.", model: "equity", rate: 17, months: 10, target: 1_250_000, progress: 61 },
  { title: "Vegetable Farm Borehole", category: "Horticulture", state: "FCT Abuja", city: "Kuje", farmer: "Rita Nnamdi", blurb: "A solar borehole and drip kits for leafy vegetables sold to Abuja hotels.", model: "fixed_gain", rate: 12, months: 8, target: 1_050_000, progress: 74 },
  { title: "Cattle Ranch Water Points", category: "Livestock", state: "Taraba", city: "Jalingo", farmer: "Bako Shuaibu", blurb: "Dams and water troughs that keep ranch cattle on a single site year round.", model: "equity", rate: 21, months: 28, target: 4_800_000, progress: 29 },
  { title: "Cucumber Export Trial", category: "Horticulture", state: "Plateau", city: "Bokkos", farmer: "Lydia Pam", blurb: "A trial season of export-quality cucumber with a packing partner in Jos.", model: "fixed_gain", rate: 11, months: 5, target: 600_000, progress: 88 },
  { title: "Hatchery Egg Incubators", category: "Poultry", state: "Enugu", city: "Enugu", farmer: "Chukwudi Ani", blurb: "Commercial incubators to produce day-old chicks for nearby farms.", model: "equity", rate: 15, months: 16, target: 2_350_000, progress: 43 },
  { title: "Shea Butter Women's Group", category: "Agro Processing", state: "Niger", city: "Kontagora", farmer: "Maryam Abubakar", blurb: "Mechanical kneaders and packaging for a women-led shea butter group.", model: "equity", rate: 14, months: 15, target: 1_150_000, progress: 56 },
  { title: "Groundnut Shelling Machines", category: "Farm Equipment", state: "Kano", city: "Dawakin Tofa", farmer: "Sani Abdullahi", blurb: "Shelling machines offered as a pay-per-bag service to local growers.", model: "fixed_gain", rate: 16, months: 11, target: 1_900_000, progress: 68 },
  { title: "Hibiscus Drying Yard", category: "Crop Farming", state: "Jigawa", city: "Hadejia", farmer: "Rabiu Kabir", blurb: "Raised drying beds and a store for zobo-grade hibiscus calyces.", model: "equity", rate: 12, months: 9, target: 850_000, progress: 21 },
  { title: "Snail Farming Units", category: "Livestock", state: "Akwa Ibom", city: "Uyo", farmer: "Ekaette Udo", blurb: "Giant African land snail units supplying restaurants and exporters.", model: "equity", rate: 13, months: 12, target: 750_000, progress: 46 },
  { title: "Fish Feed Mill", category: "Agro Processing", state: "Anambra", city: "Onitsha", farmer: "Obinna Chukwu", blurb: "A small pelletiser to produce affordable floating feed for pond farmers.", model: "fixed_gain", rate: 19, months: 20, target: 3_300_000, progress: 63 },
  { title: "Banana Ripening Rooms", category: "Horticulture", state: "Rivers", city: "Port Harcourt", farmer: "Ibinabo Harry", blurb: "Controlled ripening rooms that reduce losses for market banana traders.", model: "fixed_gain", rate: 14, months: 9, target: 1_400_000, progress: 79 },
  { title: "Wheat Dry-Season Farm", category: "Crop Farming", state: "Kebbi", city: "Argungu", farmer: "Umar Faruk", blurb: "Dry-season wheat on irrigated plots with a flour-mill buyer lined up.", model: "equity", rate: 16, months: 7, target: 2_700_000, progress: 51 },
  { title: "Duck and Turkey Farm", category: "Poultry", state: "Ekiti", city: "Ado-Ekiti", farmer: "Tope Fasuyi", blurb: "A mixed ducks-and-turkeys unit for festive and restaurant demand.", model: "equity", rate: 15, months: 12, target: 1_000_000, progress: 35 },
  { title: "Cassava Stem Nursery", category: "Crop Farming", state: "Imo", city: "Owerri", farmer: "Nkechi Amadi", blurb: "A nursery producing disease-free improved cassava stems for the region.", model: "fixed_gain", rate: 12, months: 8, target: 650_000, progress: 83 },
  { title: "Livestock Feed Silage Unit", category: "Livestock", state: "Zamfara", city: "Gusau", farmer: "Nura Maru", blurb: "Silage-making equipment to feed herds through the dry months.", model: "fixed_gain", rate: 15, months: 10, target: 1_550_000, progress: 41 },
  { title: "Beetroot and Carrot Packhouse", category: "Horticulture", state: "Plateau", city: "Barkin Ladi", farmer: "Sarah Dung", blurb: "Washing and cold chain for root vegetables bound for Lagos and Abuja.", model: "equity", rate: 18, months: 14, target: 2_050_000, progress: 57 },
];

function buildListing(seed: Seed, index: number): ListingWithFarmer {
  // Every opportunity starts from zero. Real investors and bots fill it.
  const amountRaised = 0;
  const createdAt = new Date(Date.UTC(2026, 10, 30) - index * 28 * 3600 * 1000).toISOString();
  const id = demoUuid(`${DEMO_LISTING_PREFIX}${index + 1}`);
  return {
    id,
    farmer_id: demoUuid(`demo-farmer-${index + 1}`),
    title: seed.title,
    description: seed.blurb,
    category: seed.category,
    location: `${seed.city}, ${seed.state}`,
    funding_model: seed.model,
    amount_requested: seed.target,
    amount_raised: amountRaised,
    equity_offered: seed.model === "equity" ? seed.rate : null,
    fixed_gain_rate: seed.model === "fixed_gain" ? seed.rate : null,
    duration_months: seed.months,
    duration_minutes: seed.months * 60,
    share_price: 1000,
    units_sold: amountRaised / 1000,
    pool_value: amountRaised,
    dividend_ratio: 0,
    dividends_paid: 0,
    funding_ends_at: null,
    funded_at: null,
    matures_at: null,
    settled_at: null,
    target_date: null,
    status: "active",
    rejection_reason: null,
    image_urls: [],
    created_at: createdAt,
    updated_at: createdAt,
    profiles: {
      is_bot: true,
      id: demoUuid(`demo-farmer-${index + 1}`),
      full_name: seed.farmer,
      avatar_url: null,
      city: seed.city,
      state: seed.state,
    },
  };
}

export const DEMO_LISTINGS: ListingWithFarmer[] = SEEDS.map(buildListing);

const DEMO_IDS = new Set(DEMO_LISTINGS.map((listing) => listing.id));

export function isDemoListingId(id: string) {
  return DEMO_IDS.has(id);
}

export function getDemoListing(id: string) {
  return DEMO_LISTINGS.find((listing) => listing.id === id) ?? null;
}
