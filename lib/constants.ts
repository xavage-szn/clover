export const NIGERIAN_BANKS = [
  "Access Bank",
  "Citibank Nigeria",
  "Ecobank Nigeria",
  "First Bank of Nigeria",
  "First City Monument Bank",
  "Globus Bank",
  "Guaranty Trust Bank",
  "Heritage Bank",
  "Keystone Bank",
  "OPay",
  "Paga",
  "Polaris Bank",
  "Providus Bank",
  "Stanbic IBTC Bank",
  "Standard Chartered Bank",
  "Sterling Bank",
  "Suntrust Bank",
  "Titan Trust Bank",
  "Union Bank of Nigeria",
  "United Bank for Africa",
  "Universal Bank",
  "Wema Bank",
  "Zenith Bank",
] as const;

export const NIGERIAN_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
  "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu",
  "FCT Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina",
  "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo",
  "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
] as const;

export const LISTING_CATEGORIES = [
  "Crop Farming",
  "Livestock",
  "Aquaculture",
  "Poultry",
  "Agro Processing",
  "Horticulture",
  "Apiculture",
  "Farm Equipment",
  "Other",
] as const;

export const ID_TYPES = [
  { value: "nin", label: "National Identity Number (NIN)" },
  { value: "national_id", label: "National ID Card" },
  { value: "drivers_license", label: "Driver's Licence" },
  { value: "passport", label: "International Passport" },
  { value: "voter_card", label: "Voter's Card" },
] as const;

export const VOTING_WINDOW_HOURS = 72;
export const MINIMUM_INVESTMENT = 1000;
export const MINIMUM_DEPOSIT = 1000;
