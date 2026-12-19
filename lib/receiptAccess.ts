import { createHmac, timingSafeEqual } from "crypto";

/**
 * Signed, short-lived public receipt pass token.
 *
 * The public digital pass is intentionally reachable by students who are not
 * signed in. A signed token keeps that possible without allowing anyone to
 * enumerate sequential receipt numbers and read another library's ledger.
 *
 * Server-only: this module must never be imported from a client component.
 */

const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

function getSecret(): string {
  const secret = process.env.SESSION_SECRET || process.env.RECEIPT_TOKEN_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET must be at least 16 characters to sign receipt links");
  }
  return secret;
}

function payload(receiptNo: number, slug: string, expiresAt: number): string {
  return `${receiptNo}:${slug.trim().toLowerCase()}:${expiresAt}`;
}

function sign(value: string): string {
  return createHmac("sha256", getSecret()).update(value).digest("base64url");
}

/** Create a token that unlocks the full public pass for one receipt + library. */
export function createReceiptPassToken(receiptNo: number, slug: string): string {
  const expiresAt = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const data = payload(receiptNo, slug, expiresAt);
  return `${expiresAt}.${sign(data)}`;
}

/**
 * Verify a token against an expected receipt number and tenant slug.
 * Timing-safe, expiry-checked, and bound to a single library.
 */
export function isValidReceiptPassToken(
  token: string | null | undefined,
  receiptNo: number,
  slug: string
): boolean {
  if (!token || typeof token !== "string") return false;
  const [expiresAtRaw, signature] = token.split(".");
  if (!expiresAtRaw || !signature) return false;

  const expiresAt = Number(expiresAtRaw);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) return false;

  const expected = sign(payload(receiptNo, slug, expiresAt));
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
