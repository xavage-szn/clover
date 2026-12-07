export const NIGERIAN_BANKS = [
  "Access Bank",
  "Carbon",
  "Citibank Nigeria",
  "Ecobank Nigeria",
  "FairMoney",
  "Fidelity Bank",
  "First Bank of Nigeria",
  "First City Monument Bank",
  "Globus Bank",
  "Guaranty Trust Bank",
  "Heritage Bank",
  "Jaiz Bank",
  "Keystone Bank",
  "Kuda Bank",
  "Lotus Bank",
  "Moniepoint",
  "OPay",
  "Optimus Bank",
  "Paga",
  "PalmPay",
  "Parallex Bank",
  "Polaris Bank",
  "Premium Trust Bank",
  "Providus Bank",
  "Signature Bank",
  "Sparkle",
  "Stanbic IBTC Bank",
  "Standard Chartered Bank",
  "Sterling Bank",
  "Suntrust Bank",
  "Taj Bank",
  "Titan Trust Bank",
  "Union Bank of Nigeria",
  "United Bank for Africa",
  "Unity Bank",
  "VFD Microfinance Bank",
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

export const VOTING_WINDOW_MINUTES = 3;

/** Project runtimes for the accelerated test clock. */
export const RUNTIME_OPTIONS = [
  { value: 2, label: "2 minutes" },
  { value: 3, label: "3 minutes" },
  { value: 5, label: "5 minutes" },
  { value: 10, label: "10 minutes" },
  { value: 15, label: "15 minutes" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "1 hour" },
  { value: 360, label: "6 hours" },
  { value: 1440, label: "24 hours" },
] as const;

export const FUNDING_TYPES = [
  { value: "shares", label: "Company shares", hint: "Register your company, then sell shares that investors can hold and trade." },
  { value: "equity", label: "Equity", hint: "A stake in the project. Value follows the pool, no dividends." },
  { value: "fixed_gain", label: "Loan", hint: "Lenders offer their own interest rate. Each accepted loan is repaid with its own interest." },
] as const;
export const MINIMUM_INVESTMENT = 1000;
export const MINIMUM_DEPOSIT = 1000;
