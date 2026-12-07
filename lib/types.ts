export type UserRole = "farmer" | "investor" | "admin";
export type KycStatus = "not_started" | "pending" | "verified" | "rejected";
export type ListingStatus =
  | "draft"
  | "pending_review"
  | "active"
  | "funded"
  | "in_progress"
  | "matured"
  | "closed"
  | "rejected";
export type FundingModel = "equity" | "fixed_gain" | "shares";
export type InvestmentStatus = "active" | "completed" | "cancelled";
export type DisbursementStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "disbursed"
  | "failed";
export type VoteChoice = "approve" | "reject";
export type TransactionType =
  | "deposit"
  | "investment"
  | "investment_return"
  | "disbursement"
  | "refund";
export type TransactionStatus = "pending" | "completed" | "failed";
export type DisputeStatus = "open" | "under_review" | "resolved" | "closed";
export type OfferStatus = "pending" | "countered" | "accepted" | "rejected";

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  email: string;
  phone: string | null;
  date_of_birth: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  id_type: string | null;
  id_number: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_name: string | null;
  kyc_status: KycStatus;
  kyc_submitted_at: string | null;
  kyc_reviewed_at: string | null;
  kyc_rejection_reason: string | null;
  avatar_url: string | null;
  farm_name: string | null;
  farm_size_hectares: number | null;
  primary_crop: string | null;
  preferred_sector: string | null;
  investment_budget: number | null;
  suspended_at: string | null;
  suspended_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: string;
  listing_id: string;
  reviewer_id: string;
  reviewer_role: UserRole;
  phase: "during" | "after";
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlatformEvent {
  id: number;
  kind: string;
  actor_id: string | null;
  target_type: string | null;
  target_id: string | null;
  summary: string;
  meta: Record<string, unknown>;
  is_bot: boolean;
  created_at: string;
}

export interface PlatformSettings {
  min_runtime_minutes: number;
  max_runtime_minutes: number;
  min_funding_minutes: number;
  max_funding_minutes: number;
  /** The most one investor can hold in a single project, as a percent of its ask. */
  max_investor_share_pct: number;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  min_runtime_minutes: 2,
  max_runtime_minutes: 9,
  min_funding_minutes: 10,
  max_funding_minutes: 10,
  max_investor_share_pct: 60,
};

export interface Wallet {
  id: string;
  user_id: string;
  balance: number;
  escrow_balance: number;
  mediation_balance: number;
  created_at: string;
  updated_at: string;
}

export interface Listing {
  id: string;
  farmer_id: string;
  title: string;
  description: string;
  category: string;
  location: string | null;
  funding_model: FundingModel;
  amount_requested: number;
  amount_raised: number;
  equity_offered: number | null;
  fixed_gain_rate: number | null;
  duration_months: number;
  duration_minutes: number;
  share_price: number;
  units_sold: number;
  /** Equity only: how much of the stake on offer has been sold, in percent. */
  stake_sold: number;
  /** What the farmer asked for, when the listing carries Clover's markup on top of it. */
  ask_amount?: number | null;
  raise_closed_at: string | null;
  pool_value: number;
  dividend_ratio: number;
  dividends_paid: number;
  funding_ends_at: string | null;
  funded_at: string | null;
  matures_at: string | null;
  settled_at: string | null;
  target_date: string | null;
  status: ListingStatus;
  rejection_reason: string | null;
  image_urls: string[];
  settlement_started_at?: string | null;
  settlement_ends_at?: string | null;
  /** What investors were owed when settlement opened. */
  settlement_due?: number | null;
  /** What investors were short by after settlement, if anything. */
  settlement_shortfall?: number | null;
  /** Set when this opportunity sells shares of a registered company. */
  company_id?: string | null;
  /** Set on lists where verified companies are ranked first. */
  company_verified?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Investment {
  id: string;
  listing_id: string;
  investor_id: string;
  amount: number;
  units: number;
  unit_price: number | null;
  dividends_received: number;
  settled_amount: number | null;
  /** Equity only: the stake this investment bought, in percent. */
  stake_pct: number | null;
  status: InvestmentStatus;
  created_at: string;
}

export type PoolEventKind =
  | "raise"
  | "profit"
  | "dividend"
  | "disbursement"
  | "settlement"
  | "refund"
  | "loss"
  | "reconcile";

export interface PoolEvent {
  id: string;
  listing_id: string;
  kind: PoolEventKind;
  amount: number;
  pool_value_after: number;
  nav_after: number;
  note: string | null;
  created_at: string;
}

export interface DisbursementRequest {
  id: string;
  listing_id: string;
  farmer_id: string;
  amount: number;
  purpose: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  status: DisbursementStatus;
  voting_ends_at: string;
  paystack_reference: string | null;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface DisbursementVote {
  id: string;
  request_id: string;
  investor_id: string;
  vote: VoteChoice;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  amount: number;
  status: TransactionStatus;
  reference: string;
  paystack_reference: string | null;
  description: string | null;
  listing_id: string | null;
  disbursement_request_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Dispute {
  id: string;
  raised_by: string;
  listing_id: string | null;
  investment_id: string | null;
  disbursement_request_id: string | null;
  subject: string;
  description: string;
  status: DisputeStatus;
  resolution: string | null;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface Offer {
  id: string;
  listing_id: string;
  investor_id: string;
  farmer_id: string;
  amount: number;
  equity_offered: number | null;
  fixed_gain_rate: number | null;
  duration_months: number;
  status: OfferStatus;
  latest_message: string | null;
  updated_by: string | null;
  repay_bank_name?: string | null;
  repay_account_number?: string | null;
  repay_account_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OfferMessage {
  id: string;
  offer_id: string;
  sender_id: string;
  body: string;
  offer_snapshot: Record<string, unknown>;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  href: string | null;
  read: boolean;
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  admin_id: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Omit<Profile, "created_at" | "updated_at"> & {
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Profile>;
        Relationships: [];
      };
      wallets: {
        Row: Wallet;
        Insert: Omit<Wallet, "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Wallet>;
        Relationships: [];
      };
      listings: {
        Row: Listing;
        Insert: Omit<
          Listing,
          | "id" | "created_at" | "updated_at" | "amount_raised" | "status" | "rejection_reason" | "image_urls"
          | "duration_minutes" | "share_price" | "units_sold" | "stake_sold" | "raise_closed_at" | "pool_value" | "dividend_ratio"
          | "dividends_paid" | "funding_ends_at" | "funded_at" | "matures_at" | "settled_at"
        > & Partial<Pick<Listing, "duration_minutes" | "share_price">> & {
          id?: string;
          amount_raised?: number;
          status?: ListingStatus;
          rejection_reason?: string | null;
          image_urls?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Listing>;
        Relationships: [];
      };
      investments: {
        Row: Investment;
        Insert: Omit<Investment, "id" | "created_at" | "status" | "units" | "unit_price" | "dividends_received" | "settled_amount" | "stake_pct"> & {
          id?: string;
          status?: InvestmentStatus;
          created_at?: string;
        };
        Update: Partial<Investment>;
        Relationships: [];
      };
      disbursement_requests: {
        Row: DisbursementRequest;
        Insert: Omit<
          DisbursementRequest,
          "id" | "created_at" | "updated_at" | "status" | "paystack_reference" | "failure_reason"
        > & {
          id?: string;
          status?: DisbursementStatus;
          paystack_reference?: string | null;
          failure_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<DisbursementRequest>;
        Relationships: [];
      };
      disbursement_votes: {
        Row: DisbursementVote;
        Insert: Omit<DisbursementVote, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<DisbursementVote>;
        Relationships: [];
      };
      transactions: {
        Row: Transaction;
        Insert: Omit<Transaction, "id" | "created_at" | "updated_at" | "status" | "metadata"> & {
          id?: string;
          status?: TransactionStatus;
          metadata?: Record<string, unknown>;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Transaction>;
        Relationships: [];
      };
      disputes: {
        Row: Dispute;
        Insert: Omit<
          Dispute,
          "id" | "created_at" | "updated_at" | "status" | "resolution" | "resolved_by" | "resolved_at"
        > & {
          id?: string;
          status?: DisputeStatus;
          resolution?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Dispute>;
        Relationships: [];
      };
      offers: {
        Row: Offer;
        Insert: Omit<Offer, "id" | "created_at" | "updated_at" | "status" | "latest_message" | "updated_by"> & {
          id?: string;
          status?: OfferStatus;
          latest_message?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Offer>;
        Relationships: [];
      };
      offer_messages: {
        Row: OfferMessage;
        Insert: Omit<OfferMessage, "id" | "created_at" | "offer_snapshot"> & {
          id?: string;
          offer_snapshot?: Record<string, unknown>;
          created_at?: string;
        };
        Update: Partial<OfferMessage>;
        Relationships: [];
      };
      notifications: {
        Row: Notification;
        Insert: Omit<Notification, "id" | "created_at" | "read"> & {
          id?: string;
          read?: boolean;
          created_at?: string;
        };
        Update: Partial<Notification>;
        Relationships: [];
      };
      admin_audit_log: {
        Row: AdminAuditLog;
        Insert: Omit<AdminAuditLog, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<AdminAuditLog>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
    Relationships: [];
  };
}

export type ListingWithFarmer = Listing & {
  profiles: (Pick<Profile, "id" | "full_name" | "avatar_url" | "city" | "state"> & { is_bot?: boolean }) | null;
};

export type InvestmentWithListing = Investment & {
  listings: Listing | null;
};

export type DisbursementWithListing = DisbursementRequest & {
  listings: Listing | null;
};

export type DisputeWithUsers = Dispute & {
  profiles: Pick<Profile, "id" | "full_name" | "email" | "role"> | null;
  listings: Pick<Listing, "id" | "title"> | null;
};

export type LoanStatus = "active" | "overdue" | "repaid";

export interface Loan {
  id: string;
  listing_id: string;
  offer_id: string | null;
  borrower_id: string;
  lender_id: string;
  principal: number;
  rate_pct: number;
  term_months: number;
  term_minutes: number;
  total_due: number;
  repay_bank_name: string | null;
  repay_account_number: string | null;
  repay_account_name: string | null;
  status: LoanStatus;
  started_at: string;
  due_at: string;
  repaid_at: string | null;
  repaid_amount: number | null;
  created_at: string;
}

export type CompanyStatus = "registered" | "queued" | "live" | "suspended" | "rejected";

export interface Company {
  id: string;
  owner_id: string;
  name: string;
  ticker: string;
  sector: string;
  description: string;
  initial_price: number;
  price: number;
  total_shares: number;
  market_units: number;
  liquidity: number;
  treasury: number;
  profit_total: number;
  dividends_total: number;
  status: CompanyStatus;
  went_live_at: string | null;
  last_tick_at: string | null;
  verified: boolean;
  verified_at: string | null;
  deposit: number;
  queued_at: string | null;
  queue_release_at: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  created_at: string;
}

export interface CompanyHolding {
  company_id: string;
  user_id: string;
  units: number;
  cost_basis: number;
  first_bought_at: string;
  dividends_received: number;
}

export interface CompanyTrade {
  id: string;
  company_id: string;
  user_id: string;
  side: "buy" | "sell";
  kind: "primary" | "market";
  units: number;
  price: number;
  amount: number;
  listing_id: string | null;
  created_at: string;
}

export interface CompanyPricePoint {
  id: number;
  company_id: string;
  price: number;
  volume: number;
  created_at: string;
}

export interface CompanyEvent {
  id: number;
  company_id: string;
  kind: string;
  amount: number | null;
  note: string;
  created_at: string;
}

export type ContractKind = "investment" | "loan" | "company" | "shares";

export interface Contract {
  id: string;
  ref: string;
  kind: ContractKind;
  investor_id: string;
  counterparty_id: string | null;
  business_name: string;
  representative_name: string;
  title: string;
  amount: number;
  listing_id: string | null;
  company_id: string | null;
  source_id: string | null;
  terms: { label: string; value: string }[];
  signed_at: string;
  created_at: string;
}
