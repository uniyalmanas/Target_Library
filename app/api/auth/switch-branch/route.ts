import { NextResponse } from "next/server";
import { createSessionToken, requireOwner } from "@/lib/serverAuth";
import { getBrandBranchesBySlug } from "@/lib/branches";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/switch-branch
 * Allows an authenticated Owner (or SuperAdmin) to switch directly between
 * branches of the same brand without re-entering credentials.
 * Staff accounts are strictly blocked (403).
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const fromSlug = typeof body.fromSlug === "string" ? body.fromSlug.trim().toLowerCase() : "";
    const toSlug = typeof body.toSlug === "string" ? body.toSlug.trim().toLowerCase() : "";

    if (!fromSlug || !toSlug) {
      return NextResponse.json(
        { error: "Source and destination branch slugs are required." },
        { status: 400 }
      );
    }

    const auth = requireOwner(req, fromSlug);
    if (!auth.authorized || !auth.session) {
      return NextResponse.json(
        { error: auth.error || "Only library owners can switch branches." },
        { status: auth.status || 403 }
      );
    }

    const { branches } = await getBrandBranchesBySlug(fromSlug);
    const targetBranch = branches.find((b) => b.slug === toSlug);

    if (!targetBranch) {
      return NextResponse.json(
        { error: "Target branch is not linked to this owner brand." },
        { status: 403 }
      );
    }

    const isSuper = auth.session.role === "superadmin" || Boolean(auth.session.isMaster);
    const sessionPayload = {
      role: isSuper ? ("superadmin" as const) : ("owner" as const),
      libraryId: targetBranch.id,
      slug: targetBranch.slug,
      username: auth.session.username || "owner",
      fullName: auth.session.fullName || `${targetBranch.name} Owner`,
      isMaster: isSuper,
    };

    const token = createSessionToken(sessionPayload);
    const response = NextResponse.json({
      success: true,
      user: sessionPayload,
      token,
      branch: {
        id: targetBranch.id,
        slug: targetBranch.slug,
        subdomain: targetBranch.subdomain,
        name: targetBranch.name,
      },
    });

    response.cookies.set("library_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to switch branch" },
      { status: 500 }
    );
  }
}
