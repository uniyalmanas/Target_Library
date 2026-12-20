import { supabase } from "./supabase";

export interface PublicLibraryReview {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  display_name: string;
  exam_tag: string | null;
  owner_reply: string | null;
  owner_replied_at: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface LibraryReviewSummary {
  reviews: PublicLibraryReview[];
  count: number;
  average: number | null;
  available: boolean;
}

export function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = err.code || "";
  const msg = (err.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST205" ||
    code === "PGRST204" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache")
  );
}

export function computeReviewSummary(reviews: PublicLibraryReview[]): Omit<LibraryReviewSummary, "available"> {
  const count = reviews.length;
  if (count === 0) {
    return { reviews: [], count: 0, average: null };
  }
  const total = reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0);
  const average = Math.round((total / count) * 10) / 10;
  return { reviews, count, average };
}

export async function getPublicLibraryReviews(libraryId: string): Promise<LibraryReviewSummary> {
  try {
    const { data, error } = await supabase
      .from("library_reviews")
      .select("id, rating, title, comment, display_name, exam_tag, owner_reply, owner_replied_at, is_verified, created_at, updated_at")
      .eq("library_id", libraryId)
      .eq("is_hidden", false)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      if (isMissingSchemaError(error)) {
        return { reviews: [], count: 0, average: null, available: false };
      }
      return { reviews: [], count: 0, average: null, available: false };
    }

    const rows = (data || []) as PublicLibraryReview[];
    return { ...computeReviewSummary(rows), available: true };
  } catch {
    return { reviews: [], count: 0, average: null, available: false };
  }
}
