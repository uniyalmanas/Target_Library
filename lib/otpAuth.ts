import crypto from "crypto";

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const VERIFIED_EMAIL_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes
export const TRUSTED_DEVICE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const TRUSTED_DEVICE_COOKIE = "library_trusted_device";

function getOtpSecret(): string {
  const secret = process.env.SESSION_SECRET || process.env.JWT_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  throw new Error("SESSION_SECRET environment variable is missing or shorter than 16 characters.");
}

function signData(encodedData: string): string {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(encodedData)
    .digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashOtp(otp: string, salt: string): string {
  return crypto.createHash("sha256").update(`${salt}:${otp.trim()}`).digest("hex");
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}${"*".repeat(Math.max(2, local.length - prefix.length))}@${domain}`;
}

export interface OtpChallengePayload {
  email: string;
  purpose: "signup" | "login";
  salt: string;
  otpHash: string;
  exp: number;
  slug?: string;
  role?: "owner" | "staff";
  libraryId?: string;
  username?: string;
  fullName?: string;
}

export function createOtpChallengeToken(
  params: Omit<OtpChallengePayload, "salt" | "otpHash" | "exp"> & { otp: string }
): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const payload: OtpChallengePayload = {
    email: params.email.toLowerCase().trim(),
    purpose: params.purpose,
    salt,
    otpHash: hashOtp(params.otp, salt),
    exp: Date.now() + OTP_EXPIRY_MS,
    slug: params.slug,
    role: params.role,
    libraryId: params.libraryId,
    username: params.username,
    fullName: params.fullName,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signData(encoded)}`;
}

export function verifyOtpChallengeToken(
  token: string,
  otp: string
): OtpChallengePayload | null {
  if (!token || !otp) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;

  if (!safeEqual(sig, signData(encoded))) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as OtpChallengePayload;
    if (!payload.exp || Date.now() > payload.exp) return null;
    if (!safeEqual(hashOtp(otp, payload.salt), payload.otpHash)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function createVerifiedEmailToken(email: string): string {
  const payload = {
    email: email.toLowerCase().trim(),
    exp: Date.now() + VERIFIED_EMAIL_EXPIRY_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signData(encoded)}`;
}

export function verifyVerifiedEmailToken(token: string): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!safeEqual(sig, signData(encoded))) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as { email?: string; exp?: number };
    if (!payload.email || !payload.exp || Date.now() > payload.exp) return null;
    return payload.email.toLowerCase().trim();
  } catch {
    return null;
  }
}

interface TrustedDeviceEntry {
  email: string;
  slug: string;
  role: string;
  exp: number;
}

export function createTrustedDeviceToken(params: {
  email: string;
  slug: string;
  role: string;
}): string {
  const payload: TrustedDeviceEntry = {
    email: params.email.toLowerCase().trim(),
    slug: params.slug.toLowerCase().trim(),
    role: params.role,
    exp: Date.now() + TRUSTED_DEVICE_MAX_AGE_SECONDS * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signData(encoded)}`;
}

export function isTrustedDevice(
  req: Request,
  params: { email: string; slug: string; role: string }
): boolean {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return false;

  const cookies = cookieHeader.split(";").map((c) => c.trim());
  const match = cookies.find((c) => c.startsWith(`${TRUSTED_DEVICE_COOKIE}=`));
  if (!match) return false;

  const token = decodeURIComponent(match.slice(`${TRUSTED_DEVICE_COOKIE}=`.length).trim());
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [encoded, sig] = parts;
  if (!safeEqual(sig, signData(encoded))) return false;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as TrustedDeviceEntry;
    if (!payload.exp || Date.now() > payload.exp) return false;
    return (
      payload.email === params.email.toLowerCase().trim() &&
      payload.slug === params.slug.toLowerCase().trim() &&
      payload.role === params.role
    );
  } catch {
    return false;
  }
}
