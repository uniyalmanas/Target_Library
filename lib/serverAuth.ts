import crypto from "crypto";

export interface SessionPayload {
  role: "superadmin" | "owner" | "staff" | "student";
  libraryId?: string;
  slug?: string;
  username?: string;
  fullName?: string;
  isMaster?: boolean;
  exp: number; // timestamp in ms
}

// 7 days expiration
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

// Module-scoped ephemeral fallback secret to avoid predictable seeds if SESSION_SECRET is unset
let runtimeEphemeralSecret: string | null = null;

function getSecretKey(): string {
  const envSecret = process.env.SESSION_SECRET || process.env.JWT_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }

  // Use cryptographically secure runtime random bytes instead of deterministic public seeds
  if (!runtimeEphemeralSecret) {
    runtimeEphemeralSecret = crypto.randomBytes(32).toString("hex");
    if (process.env.NODE_ENV === "production") {
      console.warn("⚠️ SECURITY WARNING: SESSION_SECRET is not configured in environment. Using ephemeral random key.");
    }
  }
  return runtimeEphemeralSecret;
}

function safeCompare(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Creates a cryptographically signed HMAC-SHA256 session token.
 */
export function createSessionToken(
  payload: Omit<SessionPayload, "exp">,
  durationMs: number = SESSION_DURATION_MS
): string {
  const secret = getSecretKey();
  const sessionData: SessionPayload = {
    ...payload,
    exp: Date.now() + durationMs,
  };

  const encodedData = Buffer.from(JSON.stringify(sessionData)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(encodedData).digest("base64url");

  return `${encodedData}.${signature}`;
}

/**
 * Verifies a token string and returns the payload if valid and not expired.
 * Uses timingSafeEqual to prevent side-channel timing attacks.
 */
export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedData, signature] = parts;
  const secret = getSecretKey();

  try {
    const expectedSig = crypto.createHmac("sha256", secret).update(encodedData).digest("base64url");
    const sigBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSig);

    if (sigBuffer.length !== expectedBuffer.length) return null;
    if (!crypto.timingSafeEqual(sigBuffer, expectedBuffer)) return null;

    const jsonStr = Buffer.from(encodedData, "base64url").toString("utf8");
    const payload = JSON.parse(jsonStr) as SessionPayload;

    // Check expiration
    if (!payload.exp || Date.now() > payload.exp) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

/**
 * Extracts the session token from a Request (Cookie or Authorization header).
 */
export function extractTokenFromRequest(req: Request): string | null {
  // 1. Check Authorization header: Bearer <token>
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }

  // 2. Check Cookie header: library_session=<token>
  const cookieHeader = req.headers.get("cookie");
  if (cookieHeader) {
    const cookies = cookieHeader.split(";").map((c) => c.trim());
    for (const cookie of cookies) {
      if (cookie.startsWith("library_session=")) {
        return cookie.slice("library_session=".length).trim();
      }
    }
  }

  return null;
}

/**
 * Extracts and verifies the session from an incoming Request.
 */
export function getSession(req: Request): SessionPayload | null {
  const token = extractTokenFromRequest(req);
  return verifySessionToken(token);
}

/**
 * Guard: Requires at least Staff authorization for the given library slug.
 * SuperAdmins, Owners, and Staff members of the library are authorized.
 */
export function requireStaff(
  req: Request,
  targetSlug?: string
): { authorized: boolean; error?: string; status?: number; session?: SessionPayload } {
  const session = getSession(req);

  // Fallback for owner/staff password in header during transition (backward compatibility)
  const legacyOwnerHeader = req.headers.get("x-owner-auth");
  const ownerPass = process.env.OWNER_PASSWORD || process.env.NEXT_PUBLIC_OWNER_PASSWORD || "TargetOwner2026";
  const staffPass = process.env.ADMIN_PASSWORD || process.env.NEXT_PUBLIC_ADMIN_PASSWORD || "Target2026";

  if (legacyOwnerHeader && ((ownerPass && safeCompare(legacyOwnerHeader, ownerPass)) || (staffPass && safeCompare(legacyOwnerHeader, staffPass)))) {
    return {
      authorized: true,
      session: {
        role: ownerPass && safeCompare(legacyOwnerHeader, ownerPass) ? "owner" : "staff",
        slug: targetSlug,
        exp: Date.now() + 3600000,
      },
    };
  }

  if (!session) {
    return { authorized: false, error: "Authentication required. Please sign in.", status: 401 };
  }

  // SuperAdmins have access to all libraries
  if (session.role === "superadmin" || session.isMaster) {
    return { authorized: true, session };
  }

  // Check tenant match if targetSlug is specified
  if (targetSlug && session.slug && session.slug.toLowerCase() !== targetSlug.toLowerCase()) {
    return { authorized: false, error: "Access denied for this library tenant.", status: 403 };
  }

  if (session.role === "staff" || session.role === "owner") {
    return { authorized: true, session };
  }

  return { authorized: false, error: "Insufficient permissions.", status: 403 };
}

/**
 * Guard: Requires Owner authorization.
 * Only Owners and SuperAdmins are authorized.
 */
export function requireOwner(
  req: Request,
  targetSlug?: string
): { authorized: boolean; error?: string; status?: number; session?: SessionPayload } {
  const session = getSession(req);

  // Fallback for legacy owner password in header during transition
  const legacyOwnerHeader = req.headers.get("x-owner-auth");
  const ownerPass = process.env.OWNER_PASSWORD || process.env.NEXT_PUBLIC_OWNER_PASSWORD || "TargetOwner2026";

  if (legacyOwnerHeader && ownerPass && safeCompare(legacyOwnerHeader, ownerPass)) {
    return {
      authorized: true,
      session: {
        role: "owner",
        slug: targetSlug,
        exp: Date.now() + 3600000,
      },
    };
  }

  if (!session) {
    return { authorized: false, error: "Owner authentication required.", status: 401 };
  }

  if (session.role === "superadmin" || session.isMaster) {
    return { authorized: true, session };
  }

  if (session.role !== "owner") {
    return { authorized: false, error: "Owner privilege required for this operation.", status: 403 };
  }

  if (targetSlug && session.slug && session.slug.toLowerCase() !== targetSlug.toLowerCase()) {
    return { authorized: false, error: "Access denied for this library tenant.", status: 403 };
  }

  return { authorized: true, session };
}

/**
 * Guard: Requires SuperAdmin authorization.
 * Only SaaS Platform Founder / SuperAdmin is authorized.
 */
export function requireSuperAdmin(
  req: Request
): { authorized: boolean; error?: string; status?: number; session?: SessionPayload } {
  const session = getSession(req);

  // Check legacy header if founder master password matches
  const legacyOwnerHeader = req.headers.get("x-owner-auth");
  const founderPass = process.env.FOUNDER_MASTER_PASSWORD || process.env.NEXT_PUBLIC_FOUNDER_PASSWORD;

  if (legacyOwnerHeader && founderPass && safeCompare(legacyOwnerHeader, founderPass)) {
    return {
      authorized: true,
      session: {
        role: "superadmin",
        username: "founder",
        isMaster: true,
        exp: Date.now() + 3600000,
      },
    };
  }

  if (!session) {
    return { authorized: false, error: "SuperAdmin authentication required.", status: 401 };
  }

  if (session.role === "superadmin" || session.isMaster) {
    return { authorized: true, session };
  }

  return { authorized: false, error: "Forbidden: SuperAdmin privileges required.", status: 403 };
}
