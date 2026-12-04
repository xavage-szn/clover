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

export function getEnv(key: EnvKey): string {
  if (values[key]) return values[key] as string;
  const value = process.env[key];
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
