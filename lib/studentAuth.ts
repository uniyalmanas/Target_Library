import crypto from "crypto";
import type { NextResponse } from "next/server";

export const STUDENT_COOKIE_NAME = "student_session";
const STUDENT_SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface StudentSessionPayload {
  role: "student";
  libraryId: string;
  slug: string;
  studentId: number;
  memberName: string;
  phone: string | null;
  email?: string | null;
  authMethod: "google" | "pin";
  exp: number;
}

function getSecretKey(): string {
  const envSecret = process.env.SESSION_SECRET || process.env.JWT_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  throw new Error("SESSION_SECRET environment variable is missing or shorter than 16 characters.");
}

export function createStudentSessionToken(
  payload: Omit<StudentSessionPayload, "role" | "exp">,
  durationMs: number = STUDENT_SESSION_DURATION_MS
): string {
  const secret = getSecretKey();
  const data: StudentSessionPayload = {
    role: "student",
    ...payload,
    exp: Date.now() + durationMs,
  };
  const encoded = Buffer.from(JSON.stringify(data)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyStudentSessionToken(token?: string | null): StudentSessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, signature] = parts;
  const secret = getSecretKey();

  try {
    const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as StudentSessionPayload;
    if (payload.role !== "student" || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    if (!payload.libraryId || !payload.slug || !Number.isFinite(Number(payload.studentId))) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function extractStudentToken(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(";").map((c) => c.trim());
  for (const cookie of cookies) {
    if (cookie.startsWith(`${STUDENT_COOKIE_NAME}=`)) {
      return cookie.slice(STUDENT_COOKIE_NAME.length + 1).trim();
    }
  }
  return null;
}

export function getStudentSession(req: Request, targetSlug?: string): StudentSessionPayload | null {
  const session = verifyStudentSessionToken(extractStudentToken(req));
  if (!session) return null;
  if (targetSlug && session.slug.toLowerCase() !== targetSlug.toLowerCase()) {
    return null;
  }
  return session;
}

export function setStudentSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(STUDENT_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(STUDENT_SESSION_DURATION_MS / 1000),
  });
}

export function clearStudentSessionCookie(res: NextResponse): void {
  res.cookies.set(STUDENT_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function isValidStudentPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4,6}$/.test(pin.trim());
}

/**
 * Formats a member's full name into a privacy-safe public reviewer name,
 * e.g. "Manas Uniyal" -> "Manas U."
 */
export function getPublicReviewerName(fullName?: string | null): string {
  const clean = (fullName || "").replace(/\s+/g, " ").trim();
  if (!clean) return "Student";
  const parts = clean.split(" ");
  if (parts.length === 1) return parts[0].slice(0, 30);
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`.slice(0, 50);
}

/**
 * Validates that a post-login redirect stays safely on the current origin.
 */
export function safeRelativeRedirect(raw?: string | null, fallback: string = "/"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}

const CLAIM_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface StudentClaimPayload {
  purpose: "student_claim";
  libraryId: string;
  slug: string;
  studentId: number;
  fp: string; // single-use fingerprint of (pin_updated_at + email)
  exp: number;
}

/**
 * Generates a short fingerprint of a student's current auth credentials.
 * The moment the student sets a PIN or links a Google email, the fingerprint
 * changes and any previously issued WhatsApp claim link is automatically invalidated.
 */
export function buildClaimFingerprint(
  pinUpdatedAt?: string | null,
  email?: string | null
): string {
  const raw = `${pinUpdatedAt || "none"}|${(email || "none").toLowerCase().trim()}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

export function createStudentClaimToken(
  payload: Omit<StudentClaimPayload, "purpose" | "exp">,
  durationMs: number = CLAIM_DURATION_MS
): string {
  const secret = getSecretKey();
  const data: StudentClaimPayload = {
    purpose: "student_claim",
    ...payload,
    exp: Date.now() + durationMs,
  };
  const encoded = Buffer.from(JSON.stringify(data)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyStudentClaimToken(token?: string | null): StudentClaimPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, signature] = parts;
  const secret = getSecretKey();

  try {
    const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as StudentClaimPayload;
    if (payload.purpose !== "student_claim" || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    if (!payload.libraryId || !payload.slug || !payload.fp || !Number.isFinite(Number(payload.studentId))) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
