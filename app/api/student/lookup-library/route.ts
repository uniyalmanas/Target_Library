import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getLibraryPublicUrl, isHiddenDirectorySlug } from "@/lib/directory";
import { isMissingSchemaError } from "@/lib/reviews";
import { checkSharedRateLimit, getClientIp } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

interface MatchedMemberLibrary {
  library_id: string;
}

interface LibraryInfoRow {
  id: string;
  slug: string;
  subdomain: string | null;
  name: string;
  city: string | null;
  subscription_status: string | null;
}

/**
 * POST /api/student/lookup-library
 * Given a verified Supabase Google OAuth access_token, returns ONLY safe public info
 * for libraries where this verified email is linked to a student membership.
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = await checkSharedRateLimit(`student_find_lib_${ip}`, {
      windowMs: 10 * 60 * 1000,
      maxAttempts: 20,
      lockoutDurationMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as { access_token?: string };
    if (!body.access_token) {
      return NextResponse.json({ error: "Missing Google access token." }, { status: 400 });
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser(body.access_token);
    if (userErr || !userData?.user?.email) {
      return NextResponse.json(
        { error: userErr?.message || "Invalid or expired Google sign-in." },
        { status: 401 }
      );
    }

    const verifiedEmail = userData.user.email.toLowerCase().trim();

    const { data: memberships, error: memErr } = await supabase
      .from("members")
      .select("library_id")
      .ilike("email", verifiedEmail)
      .limit(20);

    if (memErr) {
      if (isMissingSchemaError(memErr)) {
        return NextResponse.json({ success: true, email: verifiedEmail, libraries: [] });
      }
      throw memErr;
    }

    const libraryIds = Array.from(
      new Set(((memberships || []) as MatchedMemberLibrary[]).map((m) => m.library_id).filter(Boolean))
    );

    if (libraryIds.length === 0) {
      return NextResponse.json({ success: true, email: verifiedEmail, libraries: [] });
    }

    const { data: libs, error: libErr } = await supabase
      .from("libraries")
      .select("id, slug, subdomain, name, city, subscription_status")
      .in("id", libraryIds);

    if (libErr) throw libErr;

    const publicMatches = ((libs || []) as LibraryInfoRow[])
      .filter((l) => !isHiddenDirectorySlug(l.slug) && l.subscription_status !== "suspended")
      .map((l) => ({
        slug: l.slug,
        name: l.name,
        city: l.city,
        subdomain: l.subdomain,
        portalUrl:
          l.subdomain && l.subdomain.trim()
            ? `https://${encodeURIComponent(l.subdomain.trim())}.karopadhai.com/student`
            : `${getLibraryPublicUrl(l).replace(/\/site$/, "")}/student`,
      }));

    return NextResponse.json({
      success: true,
      email: verifiedEmail,
      libraries: publicMatches,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not look up your library." },
      { status: 500 }
    );
  }
}
