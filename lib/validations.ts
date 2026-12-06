import { z } from "zod";
import { ID_TYPES, MINIMUM_DEPOSIT, MINIMUM_INVESTMENT } from "@/lib/constants";

const namePattern = /^[\p{L}][\p{L}\s'.-]{1,78}$/u;
const phonePattern = /^(?:\+234|0)[789]\d{9}$/;
const accountNumberPattern = /^\d{10}$/;

export const roleSchema = z.enum(["farmer", "investor"]);

export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s()-]/g, ""))
  .refine((value) => phonePattern.test(value), {
    message: "Enter a valid Nigerian phone number, e.g. 08012345678",
  });

export const dateOfBirthSchema = z
  .string()
  .min(1, "Date of birth is required")
  .refine((value) => !Number.isNaN(new Date(value).getTime()), "Enter a valid date")
  .refine((value) => {
    const dob = new Date(value);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) age--;
    return age >= 18 && age <= 100;
  }, "You must be at least 18 years old");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[a-zA-Z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

const bankFields = {
  bank_name: z.string().min(2, "Select your bank"),
  bank_account_number: z
    .string()
    .trim()
    .regex(accountNumberPattern, "Account number must be exactly 10 digits"),
  bank_account_name: z
    .string()
    .trim()
    .regex(namePattern, "Enter the exact account name on your bank account"),
};

export const signUpSchema = z
  .object({
    role: roleSchema,
    full_name: z.string().trim().regex(namePattern, "Enter your full name"),
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    phone: phoneSchema,
    date_of_birth: dateOfBirthSchema,
    address: z.string().trim().min(5, "Enter your residential address"),
    city: z.string().trim().min(2, "Enter your city"),
    state: z.string().min(2, "Select your state"),
    id_type: z.enum(ID_TYPES.map((item) => item.value) as [string, ...string[]], {
      errorMap: () => ({ message: "Select an ID type" }),
    }),
    id_number: z
      .string()
      .trim()
      .min(5, "Enter a valid ID number")
      .max(30, "ID number is too long")
      .regex(/^[a-zA-Z0-9-]+$/, "Use letters, numbers and hyphens only"),
    ...bankFields,
    farm_name: z.string().trim().max(80).optional().nullable(),
    farm_size_hectares: z.preprocess(
      (value) => (value === "" || value === null ? undefined : value),
      z.coerce.number().min(0.1).max(100000).optional()
    ),
    primary_crop: z.string().trim().max(80).optional().nullable(),
    preferred_sector: z.string().trim().max(80).optional().nullable(),
    investment_budget: z.preprocess(
      (value) => (value === "" || value === null ? undefined : value),
      z.coerce.number().min(1000).optional()
    ),
    password: passwordSchema,
    confirm_password: z.string(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  })
  .superRefine((data, ctx) => {
    if (data.role === "farmer") {
      if (!data.farm_name) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["farm_name"], message: "Enter your farm name" });
      }
      if (!data.farm_size_hectares) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["farm_size_hectares"], message: "Enter your farm size" });
      }
      if (!data.primary_crop) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["primary_crop"], message: "Enter your main crop or activity" });
      }
    }
    if (data.role === "investor") {
      if (!data.preferred_sector) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["preferred_sector"], message: "Select a preferred sector" });
      }
      if (!data.investment_budget) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["investment_budget"], message: "Enter your investment budget" });
      }
    }
  });

export type SignUpInput = z.input<typeof signUpSchema>;
export type SignUpValues = z.output<typeof signUpSchema>;

export const kycSchema = z.object({
  phone: phoneSchema,
  date_of_birth: dateOfBirthSchema,
  address: z.string().trim().min(5, "Enter your residential address"),
  city: z.string().trim().min(2, "Enter your city"),
  state: z.string().min(2, "Select your state"),
  id_type: z.string().min(2, "Select an ID type"),
  id_number: z
    .string()
    .trim()
    .min(5, "Enter a valid ID number")
    .regex(/^[a-zA-Z0-9-]+$/, "Use letters, numbers and hyphens only"),
  ...bankFields,
});

export type KycValues = z.output<typeof kycSchema>;

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export type SignInValues = z.output<typeof signInSchema>;

export const listingSchema = z
  .object({
    title: z.string().trim().min(8, "Give your opportunity a clear title").max(90),
    description: z
      .string()
      .trim()
      .min(40, "Describe your project in at least 40 characters")
      .max(2000),
    category: z.string().min(2, "Select a category"),
    location: z.string().trim().min(2, "Enter the farm location"),
    funding_model: z.enum(["shares", "equity", "fixed_gain"]),
    amount_requested: z.coerce
      .number({ invalid_type_error: "Enter an amount" })
      .min(MINIMUM_INVESTMENT, `Minimum request is ₦${MINIMUM_INVESTMENT.toLocaleString()}`)
      .max(100_000_000, "Amount is too large"),
    equity_offered: z.coerce.number().min(1).max(80).nullable().optional(),
    fixed_gain_rate: z.coerce.number().min(1).max(100).nullable().optional(),
    duration_minutes: z.coerce
      .number()
      .int("Use whole minutes")
      .min(1, "Minimum runtime is 1 minute")
      .max(10080, "Maximum runtime is 7 days"),
    share_price: z.coerce.number().min(100, "Minimum share price is ₦100").max(1_000_000).optional(),
    target_date: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.funding_model === "equity" && !data.equity_offered) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["equity_offered"],
        message: "Enter the percentage equity you are offering",
      });
    }
    if (data.funding_model === "fixed_gain" && !data.fixed_gain_rate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fixed_gain_rate"],
        message: "Enter the fixed gain percentage",
      });
    }
    if (data.target_date && Number.isNaN(new Date(data.target_date).getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["target_date"],
        message: "Enter a valid date",
      });
    }
  });

export type ListingValues = z.output<typeof listingSchema>;

export const investmentSchema = z.object({
  listing_id: z.string().uuid(),
  amount: z.coerce
    .number({ invalid_type_error: "Enter an amount" })
    .min(MINIMUM_INVESTMENT, `Minimum investment is ₦${MINIMUM_INVESTMENT.toLocaleString()}`)
    .positive(),
});

export const depositSchema = z.object({
  amount: z.coerce
    .number({ invalid_type_error: "Enter an amount" })
    .min(MINIMUM_DEPOSIT, `Minimum deposit is ₦${MINIMUM_DEPOSIT.toLocaleString()}`)
    .max(10_000_000, "Maximum deposit is ₦10,000,000"),
});

export const disbursementRequestSchema = z.object({
  listing_id: z.string().uuid(),
  amount: z.coerce
    .number({ invalid_type_error: "Enter an amount" })
    .min(1000, "Minimum request is ₦1,000"),
  purpose: z.string().trim().min(10, "Describe what the funds will be used for").max(500),
  bank_name: z.string().min(2, "Select your bank"),
  bank_account_number: z
    .string()
    .trim()
    .regex(accountNumberPattern, "Account number must be exactly 10 digits"),
  bank_account_name: z.string().trim().min(3, "Enter the account name"),
});

export const voteSchema = z.object({
  request_id: z.string().uuid(),
  vote: z.enum(["approve", "reject"]),
});

export const offerSchema = z
  .object({
    listing_id: z.string().uuid(),
    amount: z.coerce
      .number({ invalid_type_error: "Enter an amount" })
      .min(1000, "Minimum offer is ₦1,000"),
    equity_offered: z.coerce.number().min(0.1).max(80).nullable().optional(),
    fixed_gain_rate: z.coerce.number().min(1).max(100).nullable().optional(),
    duration_months: z.coerce.number().int().min(1).max(60),
    message: z.string().trim().min(5, "Add a short message with your offer").max(1000),
  });

export const offerResponseSchema = z.object({
  offer_id: z.string().uuid(),
  action: z.enum(["accept", "counter", "reject"]),
  amount: z.coerce.number().min(1000, "Minimum offer is ₦1,000").optional().nullable(),
  equity_offered: z.coerce.number().min(0.1).max(80).optional().nullable(),
  fixed_gain_rate: z.coerce.number().min(1).max(100).optional().nullable(),
  duration_months: z.coerce.number().int().min(1).max(60).optional().nullable(),
  message: z.string().trim().max(1000).optional().nullable(),
});

export const disputeSchema = z.object({
  subject: z.string().trim().min(8, "Give your dispute a clear subject").max(120),
  description: z.string().trim().min(20, "Describe the issue in at least 20 characters").max(2000),
  listing_id: z.string().uuid().optional().nullable(),
  investment_id: z.string().uuid().optional().nullable(),
  disbursement_request_id: z.string().uuid().optional().nullable(),
});

export const disputeResolutionSchema = z.object({
  status: z.enum(["resolved", "closed"]),
  resolution: z.string().trim().min(10, "Enter the resolution details"),
});

export const adminListingDecisionSchema = z.object({
  status: z.enum(["active", "rejected"]),
  rejection_reason: z.string().trim().optional().nullable(),
});
