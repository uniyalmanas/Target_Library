import { NextResponse } from "next/server";
import { getSession } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/session
 * Verifies the HTTP-only `library_session` cookie (or Bearer token)
 * and returns the authenticated session payload.
 */
export async function GET(req: Request) {
  try {
    const session = getSession(req);
    if (!session) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { status: 401 }
      );
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        role: session.role,
        libraryId: session.libraryId || "",
        slug: session.slug || "",
        username: session.username || "",
        fullName: session.fullName || "",
        isMaster: Boolean(session.isMaster),
        exp: session.exp,
      },
    });
  } catch {
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 401 }
    );
  }
}
