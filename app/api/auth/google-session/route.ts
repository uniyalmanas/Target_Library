import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { createSessionToken } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/google-session
 * Cryptographically verifies a Supabase Google OAuth access_token
 * and issues the HTTP-only LibraryOS session cookie for authorized SuperAdmin accounts.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { access_token } = body;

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

    // 2. Authorize SuperAdmin Founder Email
    const allowedSuperAdminEmails = [
      (process.env.SUPERADMIN_EMAIL || "").toLowerCase().trim(),
      "uniyalmanas@gmail.com",
    ].filter(Boolean);

    const isSuperAdmin = allowedSuperAdminEmails.includes(email);

    if (!isSuperAdmin) {
      return NextResponse.json(
        {
          error: `Access denied. ${email} is not registered as a SaaS SuperAdmin. Only authorized platform founders can access this portal.`,
        },
        { status: 403 }
      );
    }

    // 3. Issue Signed SuperAdmin Master Session
    const fullName = userData.user.user_metadata?.full_name || userData.user.user_metadata?.name || "SaaS Platform Founder";

    const sessionPayload = {
      role: "superadmin" as const,
      username: email,
      fullName,
      slug: "target-library",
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
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server authentication error" },
      { status: 500 }
    );
  }
}
