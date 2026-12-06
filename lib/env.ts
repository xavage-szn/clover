type EnvKey =
  | "NEXT_PUBLIC_SUPABASE_URL"
  | "NEXT_PUBLIC_SUPABASE_ANON_KEY"
  | "SUPABASE_SERVICE_ROLE_KEY"
  | "PAYSTACK_SECRET_KEY"
  | "PAYSTACK_PUBLIC_KEY"
  | "NEXT_PUBLIC_SITE_URL"
  | "NEXT_PUBLIC_FIREBASE_API_KEY"
  | "NEXT_PUBLIC_FIREBASE_GOOGLE_CLIENT_ID";

const values: Partial<Record<EnvKey, string>> = {};

// Next.js only inlines NEXT_PUBLIC_* values into browser code when they are written out
// as literal `process.env.NEXT_PUBLIC_X` references. A dynamic `process.env[key]` lookup is
// empty in the browser, so each public variable is listed here explicitly.
const PUBLIC_ENV: Partial<Record<EnvKey, string | undefined>> = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_FIREBASE_GOOGLE_CLIENT_ID,
};

export function getEnv(key: EnvKey): string {
  if (values[key]) return values[key] as string;
  const value = key.startsWith("NEXT_PUBLIC_") ? PUBLIC_ENV[key] : process.env[key];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${key}. Copy .env.example to .env.local and fill in your keys.`
    );
  }
  values[key] = value;
  return value;
}

export function getSiteUrl() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")
  );
}

export const PAYSTACK_API = "https://api.paystack.co";
