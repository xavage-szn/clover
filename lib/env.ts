type EnvKey =
  | "NEXT_PUBLIC_SUPABASE_URL"
  | "NEXT_PUBLIC_SUPABASE_ANON_KEY"
  | "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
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
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_FIREBASE_GOOGLE_CLIENT_ID,
};

/** Public values the server hands to the browser at request time (see `runtimePublicEnv`). */
declare global {
  interface Window {
    __CLOVER_ENV__?: Partial<Record<EnvKey, string>>;
  }
}

const PUBLIC_KEYS: EnvKey[] = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SITE_URL",
];

/**
 * Reads the public values from the server's live environment. The root layout writes them into the
 * page, so the browser works even when the host sets them after the app was built.
 */
export function runtimePublicEnv(): Partial<Record<EnvKey, string>> {
  const out: Partial<Record<EnvKey, string>> = {};
  for (const key of PUBLIC_KEYS) {
    const value = process.env[key];
    if (value) out[key] = value;
  }
  return out;
}

function lookup(key: EnvKey): string | undefined {
  if (!key.startsWith("NEXT_PUBLIC_")) return process.env[key];
  const runtime = typeof window === "undefined" ? process.env[key] : window.__CLOVER_ENV__?.[key];
  return PUBLIC_ENV[key] || runtime;
}

export function getEnv(key: EnvKey): string {
  if (values[key]) return values[key] as string;
  let value = lookup(key);
  // Newer Supabase projects call the public key "publishable"; it works the same as the anon key.
  if (!value && key === "NEXT_PUBLIC_SUPABASE_ANON_KEY") value = lookup("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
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
