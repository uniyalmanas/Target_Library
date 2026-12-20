import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug } from "@/lib/tenant";
import { requireOwner } from "@/lib/serverAuth";
import { getStudentSession, getPublicReviewerName } from "@/lib/studentAuth";
import { getPublicLibraryReviews, isMissingSchemaError } from "@/lib/reviews";

export const dynamic = "force-dynamic";

/**
 * GET /api/libraries/[slug]/reviews
 * Public endpoint returning ONLY safe, non-hidden verified student reviews + real average/count.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const library = await getLibraryBySlug(slug);
    const summary = await getPublicLibraryReviews(library.id);
    return NextResponse.json({ success: true, ...summary });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load reviews." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/libraries/[slug]/reviews
 * Authenticated verified student submits or updates their single review for this library.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const session = getStudentSession(req, slug);
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to your Student Account to post a verified review." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      rating?: number;
      title?: string;
      comment?: string;
      display_name?: string;
      exam_tag?: string;
    };

    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Rating must be a whole number from 1 to 5." }, { status: 400 });
    }

    const comment = (body.comment || "").replace(/\s+/g, " ").trim();
    if (comment.length < 10 || comment.length > 800) {
      return NextResponse.json(
        { error: "Review must be between 10 and 800 characters." },
        { status: 400 }
      );
    }

    const title = (body.title || "").replace(/\s+/g, " ").trim().slice(0, 80) || null;
    const examTag = (body.exam_tag || "").replace(/\s+/g, " ").trim().slice(0, 40) || null;
    const displayName =
      (body.display_name || "").replace(/\s+/g, " ").trim().slice(0, 50) ||
      getPublicReviewerName(session.memberName);

    const { data, error } = await supabase
      .from("library_reviews")
      .upsert(
        {
          library_id: session.libraryId,
          student_id: session.studentId,
          rating,
          title,
          comment,
          display_name: displayName,
          exam_tag: examTag,
          is_verified: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "library_id,student_id" }
      )
      .select(
        "id, rating, title, comment, display_name, exam_tag, owner_reply, owner_replied_at, is_verified, is_hidden, created_at, updated_at"
      )
      .single();

    if (error) {
      if (isMissingSchemaError(error)) {
        return NextResponse.json(
          { error: "Run ADD_STUDENT_ACCOUNTS_AND_REVIEWS.sql in Supabase first." },
          { status: 503 }
        );
      }
      throw error;
    }

    return NextResponse.json({ success: true, review: data });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save review." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/libraries/[slug]/reviews
 * Library Owner replies to a review or flags/hides spam.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const auth = requireOwner(req, slug);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Owner authorization required." },
        { status: auth.status || 401 }
      );
    }

    const library = await getLibraryBySlug(slug);
    const body = (await req.json()) as {
      review_id?: string;
      owner_reply?: string | null;
      is_hidden?: boolean;
    };

    if (!body.review_id) {
      return NextResponse.json({ error: "review_id is required." }, { status: 400 });
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.owner_reply !== undefined) {
      const cleaned = (body.owner_reply || "").trim().slice(0, 600);
      updates.owner_reply = cleaned || null;
      updates.owner_replied_at = cleaned ? new Date().toISOString() : null;
    }
    if (typeof body.is_hidden === "boolean") {
      updates.is_hidden = body.is_hidden;
    }

    const { data, error } = await supabase
      .from("library_reviews")
      .update(updates)
      .eq("library_id", library.id)
      .eq("id", body.review_id)
      .select("id, owner_reply, owner_replied_at, is_hidden")
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: "Review not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, review: data });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update review." },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/libraries/[slug]/reviews
 * Student deletes their own review, or Owner removes spam review by review_id.
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const { searchParams } = new URL(req.url);
    const reviewId = searchParams.get("id");

    const studentSession = getStudentSession(req, slug);
    if (studentSession) {
      const query = supabase
        .from("library_reviews")
        .delete()
        .eq("library_id", studentSession.libraryId)
        .eq("student_id", studentSession.studentId);
      const { error } = reviewId ? await query.eq("id", reviewId) : await query;
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    const ownerAuth = requireOwner(req, slug);
    if (ownerAuth.authorized && reviewId) {
      const library = await getLibraryBySlug(slug);
      const { error } = await supabase
        .from("library_reviews")
        .delete()
        .eq("library_id", library.id)
        .eq("id", reviewId);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete review." },
      { status: 500 }
    );
  }
}
