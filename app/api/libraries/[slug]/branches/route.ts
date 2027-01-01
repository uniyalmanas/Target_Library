import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/serverAuth";
import { getBrandBranchesBySlug } from "@/lib/branches";

export const dynamic = "force-dynamic";

/**
 * GET /api/libraries/[slug]/branches
 * Owner-only endpoint returning all branches linked to this brand.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const auth = requireOwner(req, slug);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error || "Owner authorization required." },
      { status: auth.status || 403 }
    );
  }

  const { branches, rootId } = await getBrandBranchesBySlug(slug);
  return NextResponse.json(
    {
      rootId,
      branches: branches.map((b) => ({
        id: b.id,
        slug: b.slug,
        subdomain: b.subdomain,
        name: b.name,
        city: b.city,
        branch_label: b.branch_label,
        isMain: b.id === rootId,
      })),
    },
    {
      headers: {
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      },
    }
  );
}
