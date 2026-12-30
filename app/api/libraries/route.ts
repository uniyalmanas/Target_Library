import { NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { supabase } from "@/lib/supabase";
import { FALLBACK_TARGET_LIBRARY, DEFAULT_LIBRARY_SLUG, DEFAULT_SHIFTS } from "@/lib/tenant";
import { sortShiftsChronologically } from "@/lib/shifts";
import { SectionConfig, ShiftConfig } from "@/lib/types";
import { requireSuperAdmin, createSessionToken } from "@/lib/serverAuth";
import { getClientIp, checkRateLimit } from "@/lib/rateLimit";
import { verifyVerifiedEmailToken } from "@/lib/otpAuth";
import { BRANCH_MONTHLY_FEE, monthlyFeeForSeats } from "@/lib/pricing";
import { attributeLibraryReferral, recordPartnerCommissionForPayment } from "@/lib/partnerServer";

export const dynamic = "force-dynamic";

const PUBLIC_LIBRARY_FIELDS =
  "id, slug, subdomain, name, city, address, logo_url, subscription_status, trial_ends_at, subscription_ends_at";

const PUBLIC_DIRECTORY_FIELDS =
  `${PUBLIC_LIBRARY_FIELDS}, library_settings(total_seats, shifts_config)`;

function sanitizePublicLibrary(lib: Record<string, any>) {
  return {
    id: lib.id,
    slug: lib.slug,
    subdomain: lib.subdomain ?? null,
    name: lib.name,
    city: lib.city,
    logo_url: lib.logo_url ?? null,
    subscription_status: lib.subscription_status,
    trial_ends_at: lib.trial_ends_at ?? null,
    subscription_ends_at: lib.subscription_ends_at ?? null,
  };
}

/**
 * GET /api/libraries
 * Query parameters:
 *  - slug: fetch specific library by slug
 *  - all: if 'true', returns full list for SuperAdmin (or public directory fields for login)
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");
    const isAll = searchParams.get("all") === "true";
    const isSuper = requireSuperAdmin(req).authorized;

    if (slug) {
      const cleanLookup = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
      const { data, error } = await supabase
        .from("libraries")
        .select(isSuper ? "*" : PUBLIC_LIBRARY_FIELDS)
        .or(`slug.eq.${cleanLookup},subdomain.eq.${cleanLookup}`)
        .limit(1)
        .maybeSingle();

      if (error || !data) {
        if (slug === DEFAULT_LIBRARY_SLUG) {
          return NextResponse.json({
            library: isSuper ? FALLBACK_TARGET_LIBRARY : sanitizePublicLibrary(FALLBACK_TARGET_LIBRARY),
          });
        }
        return NextResponse.json({ error: "Library not found" }, { status: 404 });
      }

      return NextResponse.json(
        { library: data },
        isSuper
          ? undefined
          : {
              headers: {
                "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
              },
            }
      );
    }

    if (isAll) {
      const selectQuery = isSuper
        ? `
          *,
          library_settings (
            total_seats,
            has_sheet_enabled
          )
        `
        : PUBLIC_DIRECTORY_FIELDS;

      const { data, error } = await supabase
        .from("libraries")
        .select(selectQuery)
        .neq("slug", "platform-config")
        .not("slug", "like", "sys-%")
        .order("created_at", { ascending: false });

      if (error) {
        const fallback = isSuper
          ? FALLBACK_TARGET_LIBRARY
          : sanitizePublicLibrary(FALLBACK_TARGET_LIBRARY);
        return NextResponse.json({ libraries: [fallback] });
      }

      const fallback = isSuper
        ? FALLBACK_TARGET_LIBRARY
        : sanitizePublicLibrary(FALLBACK_TARGET_LIBRARY);
      return NextResponse.json(
        { libraries: data || [fallback] },
        isSuper
          ? undefined
          : {
              headers: {
                "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
              },
            }
      );
    }

    return NextResponse.json({
      library: isSuper ? FALLBACK_TARGET_LIBRARY : sanitizePublicLibrary(FALLBACK_TARGET_LIBRARY),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load library" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/libraries
 * Onboard a new library tenant
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rateCheck = checkRateLimit(`library_signup_${ip}`, {
      windowMs: 60 * 60 * 1000,
      maxAttempts: 5,
      lockoutDurationMs: 60 * 60 * 1000,
    });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Too many library creation attempts. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const {
      name,
      slug,
      city,
      phone,
      address,
      monthly_fee,
      total_seats = 50,
      shifts_config,
      sections_config,
      upi_id,
      upi_name,
      owner_email,
      google_access_token,
      verified_email_token,
      owner_password,
      staff_password,
      parent_slug,
      branch_label,
      referral_code,
    } = body;

    if (!name || !slug) {
      return NextResponse.json({ error: "Library name and slug are required" }, { status: 400 });
    }

    const rawOwnerPass = typeof owner_password === "string" ? owner_password.trim() : "";
    const rawStaffPass = typeof staff_password === "string" ? staff_password.trim() : "";
    if (rawStaffPass.length < 6) {
      return NextResponse.json(
        { error: "Staff password is required and must be at least 6 characters." },
        { status: 400 }
      );
    }

    // Optional cryptographic verification if onboarding via Google OAuth
    let verifiedGoogleEmail: string | null = null;
    let verifiedGoogleName: string | null = null;
    if (google_access_token) {
      const { data: userData, error: userError } = await supabase.auth.getUser(google_access_token);
      if (userError || !userData?.user?.email) {
        return NextResponse.json(
          { error: userError?.message || "Invalid or expired Google OAuth session. Please sign in with Google again." },
          { status: 401 }
        );
      }
      verifiedGoogleEmail = userData.user.email.toLowerCase().trim();
      verifiedGoogleName =
        userData.user.user_metadata?.full_name ||
        userData.user.user_metadata?.name ||
        null;
    }

    let verifiedOtpEmail: string | null = null;
    if (verified_email_token) {
      verifiedOtpEmail = verifyVerifiedEmailToken(verified_email_token);
      if (!verifiedOtpEmail) {
        return NextResponse.json(
          { error: "Email verification expired or invalid. Please verify your email OTP again." },
          { status: 401 }
        );
      }
    }

    const hasVerifiedEmail = Boolean(verifiedGoogleEmail || verifiedOtpEmail);
    if (!hasVerifiedEmail && rawOwnerPass.length < 6) {
      return NextResponse.json(
        { error: "Owner password must be at least 6 characters (or verify your Google/Email account first)." },
        { status: 400 }
      );
    }
    if (rawOwnerPass.length > 0 && rawOwnerPass.length < 6) {
      return NextResponse.json(
        { error: "Owner password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const effectiveOwnerPass = rawOwnerPass || crypto.randomBytes(32).toString("hex");

    const effectiveOwnerEmail =
      verifiedGoogleEmail ||
      verifiedOtpEmail ||
      (typeof owner_email === "string" && owner_email.trim()
        ? owner_email.toLowerCase().trim()
        : null);

    const cleanSlug = slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, "-")
      .replace(/-+/g, "-");

    // Generate a short, memorable subdomain (3-16 chars) unless reserved
    const reservedSubdomains = new Set([
      "www",
      "app",
      "api",
      "admin",
      "superadmin",
      "mail",
      "cdn",
      "assets",
    ]);
    const rawShortSub = cleanSlug
      .replace(/-(library|study-hall|study|hall|zone|center|centre)$/i, "")
      .replace(/[^a-z0-9-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 16);
    const shortSubdomain =
      rawShortSub.length >= 2 && !reservedSubdomains.has(rawShortSub)
        ? rawShortSub
        : null;

    // Resolve optional parent_library_id if creating an additional branch
    let resolvedParentId: string | null = null;
    if (typeof parent_slug === "string" && parent_slug.trim()) {
      const cleanParent = parent_slug.trim().toLowerCase();
      const parentLookup = await supabase
        .from("libraries")
        .select("id, parent_library_id")
        .eq("slug", cleanParent)
        .maybeSingle();
      if (parentLookup.data?.id) {
        resolvedParentId = parentLookup.data.parent_library_id || parentLookup.data.id;
      } else if (parentLookup.error?.code === "42703") {
        const basicParent = await supabase
          .from("libraries")
          .select("id")
          .eq("slug", cleanParent)
          .maybeSingle();
        resolvedParentId = basicParent.data?.id || null;
      }
    }

    // 1. Insert into libraries
    const libInsertPayload: Record<string, any> = {
      name,
      slug: cleanSlug,
      city: city || "Dehradun",
      phone: phone || null,
      address: address || null,
      monthly_fee:
        Number(monthly_fee) ||
        (resolvedParentId ? BRANCH_MONTHLY_FEE : monthlyFeeForSeats(Number(total_seats))),
      upi_id: upi_id || null,
      upi_name: upi_name || name,
      subscription_status: "trial",
      trial_ends_at: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString(),
      subscription_ends_at: null,
    };
    if (shortSubdomain && !resolvedParentId) {
      libInsertPayload.subdomain = shortSubdomain;
    }
    if (effectiveOwnerEmail) {
      libInsertPayload.owner_email = effectiveOwnerEmail;
    }
    if (resolvedParentId) {
      libInsertPayload.parent_library_id = resolvedParentId;
    }
    if (typeof branch_label === "string" && branch_label.trim()) {
      libInsertPayload.branch_label = branch_label.trim();
    }

    let { data: newLib, error: libErr } = await supabase
      .from("libraries")
      .insert(libInsertPayload)
      .select()
      .single();

    if (
      libErr &&
      !libErr.message?.includes("libraries_slug_key") &&
      (libErr.code === "42703" ||
        libErr.code === "23505" ||
        libErr.message?.includes("owner_email") ||
        libErr.message?.includes("subdomain") ||
        libErr.message?.includes("parent_library_id") ||
        libErr.message?.includes("branch_label"))
    ) {
      if (libErr.message?.includes("owner_email")) delete libInsertPayload.owner_email;
      if (libErr.message?.includes("parent_library_id") || libErr.code === "42703") {
        delete libInsertPayload.parent_library_id;
        delete libInsertPayload.branch_label;
      }
      if (libErr.message?.includes("subdomain") || libErr.code === "23505") {
        delete libInsertPayload.subdomain;
      }
      const retry = await supabase
        .from("libraries")
        .insert(libInsertPayload)
        .select()
        .single();
      newLib = retry.data;
      libErr = retry.error;
    }

    if (libErr || !newLib) {
      if (libErr?.code === "23505" || libErr?.message?.includes("libraries_slug_key")) {
        return NextResponse.json(
          {
            error:
              "This web address (slug) is already taken. Please choose a different slug (for example, add your area or branch number).",
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: libErr?.message || "Failed to create library" }, { status: 400 });
    }

    // 2. Insert into library_settings (with optional custom shifts & hall partitions)
    const effectiveShifts: ShiftConfig[] =
      Array.isArray(shifts_config) && shifts_config.length > 0
        ? sortShiftsChronologically(shifts_config)
        : DEFAULT_SHIFTS;

    const effectiveSections: SectionConfig[] | undefined =
      Array.isArray(sections_config) && sections_config.length > 0
        ? sections_config
        : undefined;

    const maxSectionSeat = effectiveSections
      ? Math.max(...effectiveSections.map((s) => Number(s.to_seat) || 0))
      : 0;
    const finalTotalSeats = Math.max(Number(total_seats) || 50, maxSectionSeat);

    const settingsPayload: Record<string, any> = {
      library_id: newLib.id,
      total_seats: finalTotalSeats,
      shifts_config: effectiveShifts,
      has_sheet_enabled: true,
      sheet_price_monthly: 300,
    };
    if (effectiveSections) {
      settingsPayload.sections_config = effectiveSections;
    }

    const { error: setErr } = await supabase.from("library_settings").insert(settingsPayload);
    if (setErr && (setErr.code === "42703" || setErr.message?.includes("sections_config"))) {
      delete settingsPayload.sections_config;
      await supabase.from("library_settings").insert(settingsPayload);
    }

    // 4. Pre-seed seats uses finalTotalSeats

    // 3. Create default Owner and Staff accounts with bcrypt hash
    const [hashedOwner, hashedStaff] = await Promise.all([
      bcrypt.hash(effectiveOwnerPass, 10),
      bcrypt.hash(rawStaffPass, 10),
    ]);

    const ownerUserRow: Record<string, any> = {
      library_id: newLib.id,
      username: "owner",
      password_hash: hashedOwner,
      role: "owner",
      full_name: verifiedGoogleName || `${name} Owner`,
    };
    if (effectiveOwnerEmail) {
      ownerUserRow.email = effectiveOwnerEmail;
    }

    const { error: usersErr } = await supabase.from("library_users").insert([
      ownerUserRow,
      {
        library_id: newLib.id,
        username: "staff",
        password_hash: hashedStaff,
        role: "staff",
        full_name: `${name} Desk Staff`,
      },
    ]);

    if (usersErr && (usersErr.code === "42703" || usersErr.message?.includes("email"))) {
      delete ownerUserRow.email;
      await supabase.from("library_users").insert([
        ownerUserRow,
        {
          library_id: newLib.id,
          username: "staff",
          password_hash: hashedStaff,
          role: "staff",
          full_name: `${name} Desk Staff`,
        },
      ]);
    }

    // 4. Pre-seed seats for this library
    const seatCount = finalTotalSeats;
    const seatRows = Array.from({ length: seatCount }, (_, i) => ({
      library_id: newLib.id,
      seat_number: i + 1,
    }));
    await supabase.from("seats").insert(seatRows);

    // 4b. Record Partner Programme referral attribution if a valid referral_code was provided
    if (typeof referral_code === "string" && referral_code.trim()) {
      await attributeLibraryReferral({
        referralCode: referral_code,
        libraryId: newLib.id,
        librarySlug: newLib.slug,
        libraryName: newLib.name,
        ownerPhone: phone || null,
        ownerEmail: effectiveOwnerEmail || null,
      });
    }

    // 5. If Google-verified during onboarding, issue signed HTTP-only Owner session immediately
    if (verifiedGoogleEmail) {
      const sessionPayload = {
        role: "owner" as const,
        username: verifiedGoogleEmail.split("@")[0] || "owner",
        fullName: verifiedGoogleName || `${name} Owner`,
        libraryId: newLib.id,
        slug: newLib.slug,
        isMaster: false,
      };
      const token = createSessionToken(sessionPayload);
      const response = NextResponse.json({
        success: true,
        library: newLib,
        googleVerified: true,
        user: sessionPayload,
        token,
      });

      response.cookies.set("library_session", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });

      return response;
    }

    return NextResponse.json({ success: true, library: newLib });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create library" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/libraries
 * SuperAdmin actions: Change monthly fee, extend subscription, update status
 */
export async function PUT(req: Request) {
  try {
    const auth = requireSuperAdmin(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "SuperAdmin authorization required to alter subscriptions." }, { status: auth.status || 401 });
    }

    const body = await req.json();
    const { id, monthly_fee, subscription_status, subscription_ends_at, trial_ends_at, is_lifetime_fixed, discount_code, logo_url } = body;

    if (!id) {
      return NextResponse.json({ error: "Library ID is required" }, { status: 400 });
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (monthly_fee !== undefined) updates.monthly_fee = Number(monthly_fee);
    if (subscription_status !== undefined) updates.subscription_status = subscription_status;
    if (subscription_ends_at !== undefined) updates.subscription_ends_at = subscription_ends_at;
    if (trial_ends_at !== undefined) updates.trial_ends_at = trial_ends_at;
    if (is_lifetime_fixed !== undefined) updates.is_lifetime_fixed = is_lifetime_fixed;
    if (discount_code !== undefined) updates.discount_code = discount_code;
    if (logo_url !== undefined) updates.logo_url = logo_url;

    const { data, error } = await supabase
      .from("libraries")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("PATCH /api/libraries error:", error);
      return NextResponse.json({ error: "Failed to update library" }, { status: 400 });
    }

    // If SuperAdmin explicitly marked this library active/paid, record partner commission if referred
    if (subscription_status === "active" && data && Number(data.monthly_fee || 0) > 0) {
      await recordPartnerCommissionForPayment({
        libraryId: data.id,
        planAmount: Number(data.monthly_fee),
      });
    }

    return NextResponse.json({ success: true, library: data });
  } catch (err: unknown) {
    console.error("PATCH /api/libraries error:", err);
    return NextResponse.json(
      { error: "Failed to update library" },
      { status: 500 }
    );
  }
}
