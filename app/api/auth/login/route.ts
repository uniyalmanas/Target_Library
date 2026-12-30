import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug, DEFAULT_LIBRARY_SLUG, FALLBACK_TARGET_LIBRARY } from "@/lib/tenant";
import { createSessionToken, safeCompare } from "@/lib/serverAuth";
import { checkSharedRateLimit, recordSharedFailedAttempt, resetSharedRateLimit, getClientIp } from "@/lib/rateLimit";
import { isEmailProviderConfigured, sendOtpEmail } from "@/lib/mailer";
import { createOtpChallengeToken, generateOtpCode, isTrustedDevice, maskEmail } from "@/lib/otpAuth";

export const dynamic = "force-dynamic";

async function respondWithSession(user: any, rateLimitKey?: string) {
  if (rateLimitKey) {
    await resetSharedRateLimit(rateLimitKey);
  }
  const token = createSessionToken({
    role: user.role,
    libraryId: user.libraryId,
    slug: user.slug,
    username: user.username,
    fullName: user.fullName,
    isMaster: user.isMaster,
  });

  const response = NextResponse.json({
    success: true,
    user,
    token,
  });

  response.cookies.set("library_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  });

  return response;
}

async function completeLoginOrChallenge(
  req: Request,
  library: { id: string; slug: string; name: string; owner_email?: string | null },
  user: any,
  rateLimitKey?: string
) {
  const ownerEmail = library.owner_email?.toLowerCase().trim();
  if (
    user.role === "owner" &&
    ownerEmail &&
    isEmailProviderConfigured() &&
    !isTrustedDevice(req, { email: ownerEmail, slug: library.slug, role: "owner" })
  ) {
    if (rateLimitKey) {
      await resetSharedRateLimit(rateLimitKey);
    }
    const otp = generateOtpCode();
    const otpChallengeToken = createOtpChallengeToken({
      email: ownerEmail,
      purpose: "login",
      otp,
      slug: library.slug,
      role: "owner",
      libraryId: library.id,
      username: user.username,
      fullName: user.fullName,
    });
    await sendOtpEmail({
      to: ownerEmail,
      otp,
      purpose: "login",
      libraryName: library.name,
    });
    return NextResponse.json({
      requiresOtp: true,
      otpChallengeToken,
      maskedEmail: maskEmail(ownerEmail),
      librarySlug: library.slug,
      libraryName: library.name,
    });
  }

  return respondWithSession(user, rateLimitKey);
}

/**
 * POST /api/auth/login
 * Body: { slug, role, password }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { slug = DEFAULT_LIBRARY_SLUG, role, password } = body;

    const cleanPassword = (password || "").trim();

    if (!role || !cleanPassword) {
      return NextResponse.json(
        { error: "Role and password are required" },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(req);
    const rateLimitKey = `login:${clientIp}:${slug}:${role}`;

    // Rate Limiting: Lock out after 5 consecutive failed attempts
    const rateCheck = await checkSharedRateLimit(rateLimitKey, { maxAttempts: 5, lockoutDurationMs: 15 * 60 * 1000 });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `Too many failed login attempts. Temporarily locked for security. Please try again in ${rateCheck.retryAfterSeconds}s.` },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSeconds || 900) } }
      );
    }

    // 1. SuperAdmin (Founder) Master Passcode Detection
    const founderPass = process.env.FOUNDER_MASTER_PASSWORD;
    const isFounderMasterPass = founderPass ? safeCompare(cleanPassword, founderPass) : false;

    // SuperAdmin portal login
    if (role === "superadmin") {
      if (isFounderMasterPass) {
        return respondWithSession({
          role: "superadmin",
          username: "founder",
          fullName: "SaaS Platform Founder",
          slug: slug || "target-library",
          isMaster: true,
        }, rateLimitKey);
      }

      await recordSharedFailedAttempt(rateLimitKey);
      return NextResponse.json(
        { error: "Invalid SaaS Founder password" },
        { status: 401 }
      );
    }

    // 2. Master Founder Bypass: Founder can enter ANY library with zero friction
    if (isFounderMasterPass) {
      let resolvedLibName = slug;
      let resolvedLibId = "";
      try {
        const lib = await getLibraryBySlug(slug);
        resolvedLibName = lib.name;
        resolvedLibId = lib.id;
      } catch {
        // fallback
      }
      return respondWithSession({
        role: role === "staff" ? "staff" : "owner",
        username: "superadmin_master",
        fullName: `SuperAdmin (${resolvedLibName})`,
        libraryId: resolvedLibId,
        slug: slug,
        isMaster: role !== "staff",
      }, rateLimitKey);
    }

    // 3. Regular Library Tenant authentication (owner or staff)
    let library;
    if (slug === DEFAULT_LIBRARY_SLUG) {
      library = FALLBACK_TARGET_LIBRARY;
    } else {
      const cleanLookup = slug.toLowerCase().trim().replace(/[^a-z0-9-]/g, "");
      const { data: libData, error: libErr } = await supabase
        .from("libraries")
        .select("*")
        .or(`slug.eq.${cleanLookup},subdomain.eq.${cleanLookup}`)
        .limit(1)
        .maybeSingle();

      if (libErr || !libData) {
        return NextResponse.json(
          { error: `Library "${slug}" is not registered on KaroPadhai. Only registered libraries can sign in.` },
          { status: 404 }
        );
      }
      library = libData;
    }

    // Query library_users table in database for this library
    const { data: dbUsers } = await supabase
      .from("library_users")
      .select("*")
      .eq("library_id", library.id);

    const userList = Array.isArray(dbUsers) ? dbUsers : [];
    const ownerUser = userList.find((u) => u.role === "owner");
    const staffUser = userList.find((u) => u.role === "staff");

    const checkPassword = async (userRecord: any, expectedRole: "owner" | "staff") => {
      if (!userRecord || !userRecord.password_hash) return false;
      const storedHash = userRecord.password_hash;
      if (storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$") || storedHash.startsWith("$2y$")) {
        const matches = await bcrypt.compare(cleanPassword, storedHash);
        if (matches) return true;
      }
      const isPlain = storedHash === cleanPassword;
      if (isPlain) {
        // DEPRECATED: legacy plaintext password support. Kept so live users are
        // not locked out; the stored value is transparently upgraded to bcrypt
        // on the next successful login. Remove in a future major release.
        console.warn(
          `[auth] Deprecated plaintext password fallback used for library user ${userRecord.id}; upgrading to bcrypt.`
        );
        bcrypt.hash(cleanPassword, 10).then((hashed) => {
          supabase.from("library_users").update({ password_hash: hashed }).eq("id", userRecord.id).then();
        }).catch(() => {});
        return true;
      }

      return false;
    };

    // 1. Check Owner user in database when role === "owner"
    if (role === "owner" && ownerUser && (await checkPassword(ownerUser, "owner"))) {
      return await completeLoginOrChallenge(req, library, {
        role: "owner",
        username: ownerUser.username,
        fullName: ownerUser.full_name || `${library.name} Owner`,
        libraryId: library.id,
        slug: library.slug,
        isMaster: false,
      }, rateLimitKey);
    }

    // 2. Check Staff user in database when role === "staff"
    if (role === "staff" && staffUser && (await checkPassword(staffUser, "staff"))) {
      return respondWithSession({
        role: "staff",
        username: staffUser.username,
        fullName: staffUser.full_name || `${library.name} Front Desk Staff`,
        libraryId: library.id,
        slug: library.slug,
        isMaster: false,
      }, rateLimitKey);
    }

    // 3. Optional env-var fallback ONLY for target-library if explicitly configured
    const isTargetLibrary = slug === DEFAULT_LIBRARY_SLUG;
    if (isTargetLibrary) {
      const defaultOwnerPass = process.env.OWNER_PASSWORD;
      const defaultStaffPass = process.env.ADMIN_PASSWORD;

      if (role === "owner" && defaultOwnerPass && cleanPassword === defaultOwnerPass) {
        // DEPRECATED: env password fallback retained for live compatibility.
        console.warn("[auth] Deprecated OWNER_PASSWORD env fallback used; configure a bcrypt password hash instead.");
        if (ownerUser) {
          bcrypt.hash(defaultOwnerPass, 10).then((hashed) => {
            supabase.from("library_users").update({ password_hash: hashed }).eq("id", ownerUser.id).then();
          }).catch(() => {});
        }
        return respondWithSession({
          role: "owner",
          username: ownerUser?.username || "owner",
          fullName: ownerUser?.full_name || `${library.name} Owner`,
          libraryId: library.id,
          slug: library.slug,
          isMaster: false,
        }, rateLimitKey);
      }

      if (role === "staff" && defaultStaffPass && cleanPassword === defaultStaffPass) {
        // DEPRECATED: env password fallback retained for live compatibility.
        console.warn("[auth] Deprecated ADMIN_PASSWORD env fallback used; configure a bcrypt password hash instead.");
        if (staffUser) {
          bcrypt.hash(defaultStaffPass, 10).then((hashed) => {
            supabase.from("library_users").update({ password_hash: hashed }).eq("id", staffUser.id).then();
          }).catch(() => {});
        }
        return respondWithSession({
          role: "staff",
          username: staffUser?.username || "staff",
          fullName: staffUser?.full_name || `${library.name} Front Desk Staff`,
          libraryId: library.id,
          slug: library.slug,
          isMaster: false,
        }, rateLimitKey);
      }
    }

    await recordSharedFailedAttempt(rateLimitKey);
    return NextResponse.json(
      { error: "Incorrect passcode. Please verify your password." },
      { status: 401 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Authentication error" },
      { status: 500 }
    );
  }
}
