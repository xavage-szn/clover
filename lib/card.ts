import { createHmac } from "node:crypto";

import { getEnv } from "@/lib/env";

export type CardDetails = {
  /** 16 digits, Luhn-valid. */
  number: string;
  cvv: string;
  /** MM/YY */
  expiry: string;
  last4: string;
};

function digitsFrom(userId: string, label: string, length: number) {
  const digest = createHmac("sha256", getEnv("SUPABASE_SERVICE_ROLE_KEY")).update(`${label}:${userId}`).digest();
  let digits = "";
  for (let index = 0; digits.length < length; index += 1) {
    digits += String(digest[index % digest.length] % 10);
  }
  return digits;
}

function luhnCheckDigit(partial: string) {
  let sum = 0;
  for (let index = partial.length - 1, double = true; index >= 0; index -= 1, double = !double) {
    let digit = Number(partial[index]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return String((10 - (sum % 10)) % 10);
}

/**
 * Demo card details for the test platform. They are derived from the account id with a server
 * secret, so they are stable per user and can be shown again without storing anything. This is
 * a Clover test card, not a number issued by a card network.
 */
export function getCardDetails(userId: string, createdAt: string): CardDetails {
  const partial = `4${digitsFrom(userId, "pan", 14)}`;
  const number = partial + luhnCheckDigit(partial);
  const created = new Date(createdAt);
  const expires = new Date(Date.UTC(created.getUTCFullYear() + 4, created.getUTCMonth(), 1));
  const expiry = `${String(expires.getUTCMonth() + 1).padStart(2, "0")}/${String(expires.getUTCFullYear()).slice(-2)}`;
  return { number, cvv: digitsFrom(userId, "cvv", 3), expiry, last4: number.slice(-4) };
}
