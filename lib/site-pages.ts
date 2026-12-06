export type SiteSection = {
  heading: string;
  body?: string[];
  list?: string[];
};

export type SitePage = {
  slug: string;
  title: string;
  eyebrow: string;
  intro: string;
  sections: SiteSection[];
  cta?: { label: string; href: string };
};

/**
 * Content for the footer pages. Clover is a test platform (Paystack sandbox), so these
 * pages describe the product honestly and avoid legal or regulatory claims.
 */
export const SITE_PAGES: SitePage[] = [
  {
    slug: "for-farmers",
    title: "For farmers",
    eyebrow: "Platform",
    intro:
      "List your farm or agro business once, hear from investors who want to back it, and agree on terms in a single conversation.",
    sections: [
      {
        heading: "What you can do",
        list: [
          "Post an opportunity with the amount you need, a funding model (equity or fixed gain) and a timeline.",
          "Receive offers from investors, each with their own amount, return and duration.",
          "Accept, adjust the terms with a message, or reject. Rejected offers return to the investor straight away.",
          "Request disbursements from funded opportunities, which investors vote on before money is released.",
        ],
      },
      {
        heading: "Getting started",
        body: [
          "Create a farmer account, complete your identity and bank checks, and submit your first opportunity for review. Once it is approved it appears in Explore for every investor to see.",
        ],
      },
      {
        heading: "What we ask of you",
        body: [
          "Be accurate about what the funds are for and keep investors updated. Clear, honest listings get funded faster and keep disputes rare.",
        ],
      },
    ],
    cta: { label: "Post an opportunity", href: "/signup" },
  },
  {
    slug: "for-investors",
    title: "For investors",
    eyebrow: "Platform",
    intro:
      "Back small agro businesses on terms you choose, with your money held in escrow until the farmer accepts.",
    sections: [
      {
        heading: "What you can do",
        list: [
          "Browse verified opportunities in Explore and filter by category, location and funding model.",
          "Send an offer that changes the amount, equity or gain, and duration the farmer asked for, with a message.",
          "Negotiate in one thread until the farmer accepts, counters or rejects.",
          "Track every funded opportunity, pending offer and disbursement vote from your portfolio.",
        ],
      },
      {
        heading: "How your money is protected",
        body: [
          "When you send an offer, the amount moves from your available balance into escrow. If the farmer rejects, it returns to your available balance. If the offer is accepted, it becomes an investment.",
        ],
      },
      {
        heading: "Getting started",
        body: [
          "Create an investor account, complete verification, and fund your wallet with a Paystack test deposit to try the full flow.",
        ],
      },
    ],
    cta: { label: "Start investing", href: "/signup" },
  },
  {
    slug: "about",
    title: "About Clover",
    eyebrow: "Company",
    intro:
      "Clover connects small agro businesses with investors who want transparent, negotiable deals.",
    sections: [
      {
        heading: "Why we built it",
        body: [
          "Small farms and processors often struggle to raise modest amounts of capital, while individual investors rarely get a direct, clear way to back them. Clover puts both in one conversation, with the terms written down.",
        ],
      },
      {
        heading: "What we believe",
        list: [
          "Terms should be negotiated, not imposed.",
          "Money in motion should always be visible and recoverable until both sides agree.",
          "Trust comes from verification and clear records, not promises.",
        ],
      },
      {
        heading: "Where we are today",
        body: [
          "Clover is a test and demonstration platform. Payments run on the Paystack sandbox, and no real money moves.",
        ],
      },
    ],
    cta: { label: "Explore opportunities", href: "/listings" },
  },
  {
    slug: "trust-and-safety",
    title: "Trust and safety",
    eyebrow: "Company",
    intro: "How Clover keeps deals fair for farmers and investors.",
    sections: [
      {
        heading: "Verified participants",
        body: [
          "Every farmer and investor completes identity and bank checks before money changes hands. Listings are reviewed before they appear in Explore.",
        ],
      },
      {
        heading: "Escrow by design",
        body: [
          "Funds in negotiation are held separately from spendable balances. They are released only when an offer is accepted, and returned in full when it is rejected.",
        ],
      },
      {
        heading: "Investor-approved disbursements",
        body: [
          "Farmers request money from a funded opportunity with a stated purpose. Investors vote, and funds are paid out only when the vote passes.",
        ],
      },
      {
        heading: "When something goes wrong",
        body: [
          "Either side can open a dispute from the app. The Clover team reviews the record of offers, messages and payments and records a resolution.",
        ],
      },
    ],
    cta: { label: "Read about disputes", href: "/dispute-resolution" },
  },
  {
    slug: "contact",
    title: "Contact",
    eyebrow: "Company",
    intro: "Reach the Clover team, or find the fastest route to an answer.",
    sections: [
      {
        heading: "Get in touch",
        list: [
          "General questions: hello@clover.example",
          "Account and verification help: support@clover.example",
          "Press and partnerships: partners@clover.example",
        ],
      },
      {
        heading: "Before you write",
        body: [
          "For payment or offer problems, include the reference shown in your wallet or offer page so we can find it quickly. For a disagreement with another user, open a dispute from the app instead of emailing.",
        ],
      },
      {
        heading: "Response times",
        body: [
          "Clover is a test platform, so replies are not guaranteed within a fixed time. The help centre answers most questions straight away.",
        ],
      },
    ],
    cta: { label: "Visit the help centre", href: "/help" },
  },
  {
    slug: "careers",
    title: "Careers",
    eyebrow: "Company",
    intro: "Help us build the simplest way to fund small agriculture.",
    sections: [
      {
        heading: "Open roles",
        body: [
          "There are no open roles at the moment. Clover is a small test platform, and we are not hiring right now.",
        ],
      },
      {
        heading: "Where we would hire first",
        list: [
          "Product engineering for payments, escrow and negotiation.",
          "Farmer success and field verification.",
          "Risk, compliance and customer support.",
        ],
      },
      {
        heading: "Stay in the loop",
        body: [
          "If you want to be considered when roles open, write to hello@clover.example with a short note about your work.",
        ],
      },
    ],
    cta: { label: "Contact us", href: "/contact" },
  },
  {
    slug: "help",
    title: "Help centre",
    eyebrow: "Support",
    intro: "Quick answers to the questions people ask most.",
    sections: [
      {
        heading: "Accounts and verification",
        list: [
          "Pick farmer or investor when you sign up. The form changes to match your account type.",
          "Verification asks for personal details, bank details and a government ID. See KYC verification for what is needed.",
        ],
      },
      {
        heading: "Deposits and balances",
        list: [
          "Add money with the plus button next to your wallet balance. Deposits use the Paystack sandbox.",
          "Your balance shows available funds. Money in negotiation shows separately as in mediation.",
        ],
      },
      {
        heading: "Offers and negotiation",
        list: [
          "An offer can change the amount, return and duration the farmer asked for, and must include a message.",
          "Either side can counter while the negotiation is open. Rejecting ends it and returns funds to the investor.",
        ],
      },
      {
        heading: "Still stuck?",
        body: ["Read the Paystack guide and dispute resolution pages, or contact the team."],
      },
    ],
    cta: { label: "Contact us", href: "/contact" },
  },
  {
    slug: "dispute-resolution",
    title: "Dispute resolution",
    eyebrow: "Support",
    intro: "What to do when a deal does not go as agreed.",
    sections: [
      {
        heading: "Opening a dispute",
        body: [
          "Sign in, open Disputes, and choose New dispute. Link the opportunity or investment it concerns, add a short subject and describe what happened.",
        ],
      },
      {
        heading: "What happens next",
        list: [
          "Your dispute is marked open and the other party is notified.",
          "A Clover admin reviews the offers, messages and payments on record.",
          "The status moves from open to under review to resolved, with the resolution written on the dispute.",
        ],
      },
      {
        heading: "Tips for a faster outcome",
        list: [
          "Be specific about dates, amounts and what you expected.",
          "Keep the conversation inside Clover so the record is complete.",
        ],
      },
    ],
    cta: { label: "Sign in to open a dispute", href: "/signin" },
  },
  {
    slug: "kyc-verification",
    title: "KYC verification",
    eyebrow: "Support",
    intro: "Why Clover verifies people, and what you need to get verified.",
    sections: [
      {
        heading: "Why we verify",
        body: [
          "Knowing who is on both sides of a deal is what makes escrow and negotiation safe. Verification happens before any money moves.",
        ],
      },
      {
        heading: "What you will be asked for",
        list: [
          "Personal details: full name, phone number and date of birth.",
          "Address: city and state.",
          "Bank details: bank name, account number and account name.",
          "Government ID: NIN, national ID, driver's licence, international passport or voter's card.",
          "Farmers also add farm details such as farm name, size and main crop.",
        ],
      },
      {
        heading: "Verification status",
        body: [
          "Your status shows in the top bar as pending, verified or rejected. If it is rejected, the reason is shown and you can resubmit.",
        ],
      },
    ],
    cta: { label: "Create an account", href: "/signup" },
  },
  {
    slug: "paystack-guide",
    title: "Paystack guide",
    eyebrow: "Support",
    intro: "How deposits work on Clover's test environment.",
    sections: [
      {
        heading: "Sandbox only",
        body: [
          "Clover uses the Paystack sandbox. Cards and bank details are test values, and no real money is charged or paid out.",
        ],
      },
      {
        heading: "Making a deposit",
        list: [
          "Select the plus button next to your wallet balance.",
          "Enter an amount above the minimum and continue to Paystack checkout.",
          "Pay with a Paystack test card. You return to Clover and your balance updates once the payment is confirmed.",
        ],
      },
      {
        heading: "If a deposit does not appear",
        body: [
          "Open your wallet and check the transaction status. A pending payment can take a moment to confirm. If it stays pending, note the reference and contact the team.",
        ],
      },
    ],
    cta: { label: "Visit the help centre", href: "/help" },
  },
  {
    slug: "privacy",
    title: "Privacy",
    eyebrow: "Legal",
    intro: "What Clover collects and how it is used on this test platform.",
    sections: [
      {
        heading: "What we collect",
        list: [
          "Account details you provide, such as name, email and phone number.",
          "Verification details, including bank and identity information.",
          "Activity such as offers, messages, deposits and votes.",
        ],
      },
      {
        heading: "How it is used",
        body: [
          "Your information runs the platform: verifying accounts, processing sandbox payments, showing your portfolio and resolving disputes. It is not sold.",
        ],
      },
      {
        heading: "Your choices",
        body: [
          "You can review and update your profile at any time. To ask about your data, contact the team.",
        ],
      },
      {
        heading: "Test platform notice",
        body: [
          "Clover is a demonstration. Avoid entering identity or bank information you would not want stored in a test environment.",
        ],
      },
    ],
  },
  {
    slug: "terms",
    title: "Terms",
    eyebrow: "Legal",
    intro: "The ground rules for using Clover's test platform.",
    sections: [
      {
        heading: "Using Clover",
        list: [
          "You must give accurate information and keep your login private.",
          "Listings, offers and messages must be honest and lawful.",
          "Do not use the platform to harass users or misrepresent a business.",
        ],
      },
      {
        heading: "Offers and escrow",
        body: [
          "An offer moves funds into escrow. Funds return to the investor if the farmer rejects, and become an investment if accepted.",
        ],
      },
      {
        heading: "Test environment",
        body: [
          "Payments use the Paystack sandbox, and figures shown on the site may be illustrative. Nothing here is financial advice or an offer of securities.",
        ],
      },
      {
        heading: "Changes",
        body: ["We may update these terms as the platform changes. Continued use means you accept the update."],
      },
    ],
  },
  {
    slug: "cookies",
    title: "Cookies",
    eyebrow: "Legal",
    intro: "The small files Clover stores in your browser.",
    sections: [
      {
        heading: "What we use",
        list: [
          "Sign-in cookies that keep you logged in as you move between pages.",
          "Preference storage, such as the opportunities you save to your wishlist.",
        ],
      },
      {
        heading: "What we do not use",
        body: ["Clover does not use advertising cookies or sell browsing data."],
      },
      {
        heading: "Managing cookies",
        body: [
          "You can clear or block cookies in your browser settings. Blocking sign-in cookies will log you out and stop the app from working.",
        ],
      },
    ],
  },
];

export function getSitePage(slug: string) {
  return SITE_PAGES.find((page) => page.slug === slug) ?? null;
}

export const FOOTER_LINKS = [
  {
    title: "Platform",
    links: [
      { label: "Opportunities", href: "/listings" },
      { label: "How it works", href: "/#how-it-works" },
      { label: "For farmers", href: "/for-farmers" },
      { label: "For investors", href: "/for-investors" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About Clover", href: "/about" },
      { label: "Trust & safety", href: "/trust-and-safety" },
      { label: "Contact", href: "/contact" },
      { label: "Careers", href: "/careers" },
    ],
  },
  {
    title: "Support",
    links: [
      { label: "Help centre", href: "/help" },
      { label: "Disputes", href: "/dispute-resolution" },
      { label: "KYC verification", href: "/kyc-verification" },
      { label: "Paystack guide", href: "/paystack-guide" },
    ],
  },
] as const;

export const LEGAL_LINKS = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Cookies", href: "/cookies" },
] as const;
