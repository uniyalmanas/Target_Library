import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { createSessionToken } from "@/lib/serverAuth";
import { LEGACY_SUPERADMIN_EMAIL } from "@/lib/platformConfig";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/google-session
 * Cryptographically verifies a Supabase Google OAuth access_token
 * and issues the HTTP-only LibraryOS session cookie for authorized:
 * 1. Platform SuperAdmin accounts (uniyalmanas@gmail.com)
 * 2. Library Owners (verified against libraries.owner_email or library_users.email)
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { access_token, target_slug } = body;

    if (!access_token) {
      return NextResponse.json({ error: "Missing OAuth access token" }, { status: 400 });
    }

    // 1. Verify the access token directly with Supabase Auth
    const { data: userData, error: userError } = await supabase.auth.getUser(access_token);

    if (userError || !userData?.user) {
      return NextResponse.json(
        { error: userError?.message || "Invalid or expired Google OAuth token" },
        { status: 401 }
      );
    }

    const email = (userData.user.email || "").toLowerCase().trim();
    if (!email) {
      return NextResponse.json({ error: "No verified email associated with this Google account" }, { status: 400 });
    }

    const fullName =
      userData.user.user_metadata?.full_name ||
      userData.user.user_metadata?.name ||
      email.split("@")[0] ||
      "Library Owner";

    // 2. Check Platform SuperAdmin / Founder Email
    const envSuperAdmins = (process.env.SUPERADMIN_EMAIL || "")
      .split(",")
      .map((s) => s.toLowerCase().trim())
      .filter(Boolean);
    // Compatibility fallback: the founder email remains authorized until
    // SUPERADMIN_EMAIL is configured. Remove the fallback in a future major
    // release once all founders are migrated to the env allowlist.
    const allowedSuperAdminEmails = Array.from(
      new Set([...envSuperAdmins, LEGACY_SUPERADMIN_EMAIL])
    );

    const isSuperAdmin = allowedSuperAdminEmails.includes(email);

    if (isSuperAdmin) {
      const activeSlug = target_slug ? target_slug.toLowerCase().trim() : "target-library";
      let resolvedLibraryId = "";
      if (target_slug) {
        const { data: targetLib } = await supabase
          .from("libraries")
          .select("id")
          .eq("slug", activeSlug)
          .maybeSingle();
        if (targetLib?.id) {
          resolvedLibraryId = targetLib.id;
        }
      }

      const sessionPayload = {
        role: "superadmin" as const,
        username: email,
        fullName,
        libraryId: resolvedLibraryId || undefined,
        slug: activeSlug,
        isMaster: true,
      };

      const token = createSessionToken(sessionPayload);
      const response = NextResponse.json({
        success: true,
        user: sessionPayload,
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

    // 3. Regular Library Owner Verification
    let matchedLibrary: any = null;

    // A. Check if target_slug is requested
    if (target_slug) {
      const cleanSlug = target_slug.toLowerCase().trim();
      const { data: specificLib } = await supabase
        .from("libraries")
        .select("*")
        .eq("slug", cleanSlug)
        .maybeSingle();

      if (specificLib) {
        const ownerEmail = (specificLib.owner_email || "").toLowerCase().trim();
        if (ownerEmail === email) {
          matchedLibrary = specificLib;
        } else {
          const { data: specificOwnerUser } = await supabase
            .from("library_users")
            .select("id")
            .eq("library_id", specificLib.id)
            .eq("role", "owner")
            .ilike("email", email)
            .maybeSingle();
          if (specificOwnerUser) {
            matchedLibrary = specificLib;
          }
        }
      }
    }

    // B. Search libraries table for matching owner_email
    if (!matchedLibrary) {
      const { data: ownedLibs } = await supabase
        .from("libraries")
        .select("*")
        .ilike("owner_email", email);

      if (ownedLibs && ownedLibs.length > 0) {
        matchedLibrary = ownedLibs[0];
      }
    }

    // C. Search library_users table for owner account linked to this email
    if (!matchedLibrary) {
      const { data: userAccounts } = await supabase
        .from("library_users")
        .select("*, libraries(*)")
        .ilike("email", email)
        .eq("role", "owner")
        .maybeSingle();

      if (userAccounts && userAccounts.libraries) {
        matchedLibrary = userAccounts.libraries;
      }
    }

    // D. If still not matched, reject with clear guidance
    if (!matchedLibrary) {
      return NextResponse.json(
        {
          error: `Access denied. Google account (${email}) is not linked to any registered library owner. Please sign in with your passcode or contact platform support to link your Google account.`,
        },
        { status: 403 }
      );
    }

    // 4. Issue Signed Owner Session
    const sessionPayload = {
      role: "owner" as const,
      username: email.split("@")[0] || "owner",
      fullName: fullName || `${matchedLibrary.name} Owner`,
      libraryId: matchedLibrary.id,
      slug: matchedLibrary.slug,
      isMaster: false,
    };

    const token = createSessionToken(sessionPayload);

    const response = NextResponse.json({
      success: true,
      user: sessionPayload,
      token,
      library: matchedLibrary,
    });

    response.cookies.set("library_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });

    return response;
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server authentication error" },
      { status: 500 }
    );
  }
}
