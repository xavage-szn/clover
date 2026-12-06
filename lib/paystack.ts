import { createHmac, timingSafeEqual } from "node:crypto";

import { getEnv } from "@/lib/env";

const PAYSTACK_API = "https://api.paystack.co";

/**
 * The secret key exactly as Paystack expects it. Keys pasted into hosting dashboards often pick up
 * a stray space, line break or quote, which Paystack rejects with "Format is Authorization: Bearer".
 */
export function getPaystackSecret() {
  return getEnv("PAYSTACK_SECRET_KEY").replace(/[\s"']+/g, "");
}

/**
 * Thin, server-only wrapper around the Paystack REST API. Secrets are read
 * lazily so importing this module never requires a populated .env file.
 */
export async function paystackFetch<T = any>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${getPaystackSecret()}`);
  headers.set("Content-Type", "application/json");

  const response = await fetch(
    `${PAYSTACK_API}${path.startsWith("/") ? path : `/${path}`}`,
    {
      ...init,
      headers,
      cache: "no-store",
    }
  );

  const payload = (await response.json().catch(() => null)) as
    | { status?: boolean; message?: string }
    | null;

  if (!response.ok || payload?.status === false) {
    throw new Error(
      payload?.message || `Paystack request failed with status ${response.status}.`
    );
  }

  return payload as T;
}

export interface InitializePaymentInput {
  email: string;
  /** Amount in naira. Converted to kobo for Paystack. */
  amount: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

export async function initializePayment({
  email,
  amount,
  reference,
  callbackUrl,
  metadata,
}: InitializePaymentInput): Promise<{ authorization_url: string; reference: string }> {
  const response = await paystackFetch<{
    data: { authorization_url: string; reference: string };
  }>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email,
      amount: Math.round(amount * 100),
      reference,
      callback_url: callbackUrl,
      metadata,
    }),
  });

  return {
    authorization_url: response.data.authorization_url,
    reference: response.data.reference,
  };
}

export async function verifyPayment(reference: string): Promise<any> {
  const response = await paystackFetch<{ data: any }>(
    `/transaction/verify/${encodeURIComponent(reference)}`
  );
  return response.data;
}

export async function getBankCodeByName(bankName: string): Promise<string> {
  const response = await paystackFetch<{
    data: Array<{ name: string; code: string }>;
  }>("/bank?country=nigeria");

  const name = bankName.trim().toLowerCase();
  const bank = response.data?.find((item) => item.name?.trim().toLowerCase() === name);

  if (!bank?.code) {
    throw new Error(`We could not find a Paystack bank code for "${bankName}".`);
  }

  return bank.code;
}

export interface InitiateTransferInput {
  accountNumber: string;
  bankCode: string;
  recipientName: string;
  /** Amount in naira. Converted to kobo for Paystack. */
  amount: number;
  reference: string;
}

export async function initiateTransfer({
  accountNumber,
  bankCode,
  recipientName,
  amount,
  reference,
}: InitiateTransferInput): Promise<{ reference: string; status: string }> {
  const recipient = await paystackFetch<{
    data: { recipient_code: string };
  }>("/transferrecipient", {
    method: "POST",
    body: JSON.stringify({
      type: "nuban",
      name: recipientName,
      account_number: accountNumber,
      bank_code: bankCode,
      currency: "NGN",
    }),
  });

  if (!recipient.data?.recipient_code) {
    throw new Error("Paystack did not return a transfer recipient code.");
  }

  const transfer = await paystackFetch<{
    data: { reference: string; status: string };
  }>("/transfer", {
    method: "POST",
    body: JSON.stringify({
      source: "balance",
      amount: Math.round(amount * 100),
      recipient: recipient.data.recipient_code,
      reference,
      note: "Clover disbursement",
    }),
  });

  return {
    reference: transfer.data.reference,
    status: transfer.data.status,
  };
}

/** Verify the x-paystack-signature header against the raw request body. */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;

  const expected = createHmac("sha512", getPaystackSecret())
    .update(rawBody, "utf8")
    .digest("hex");

  const expectedBuffer = Buffer.from(expected, "utf8");
  const receivedBuffer = Buffer.from(signature, "utf8");

  // Compare equal-length buffers only; timingSafeEqual throws on length mismatch.
  if (expectedBuffer.length !== receivedBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, receivedBuffer);
}
