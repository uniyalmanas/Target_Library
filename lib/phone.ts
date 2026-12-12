import { SupabaseClient } from "@supabase/supabase-js";

/**
 * Normalize a phone number to its 10-digit Indian mobile form where possible.
 * Returns null if the input is empty or has no digits.
 */
export function normalizePhone10(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Case-insensitive, whitespace-normalized name comparison.
 */
export function namesMatch(a?: string | null, b?: string | null): boolean {
  const norm = (s?: string | null) =>
    (s || "").trim().toLowerCase().replace(/\s+/g, " ");
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  return na === nb;
}

export interface PhoneMemberMatch {
  student_id: number;
  name: string;
  phone: string | null;
}

/**
 * Look up all existing members in a library sharing a normalized 10-digit phone.
 * Optionally excludes a specific student_id.
 */
export async function findMembersByPhone(
  supabase: SupabaseClient,
  libraryId: string,
  phone: string,
  excludeStudentId?: number
): Promise<PhoneMemberMatch[]> {
  const normalized = normalizePhone10(phone);
  if (!normalized) return [];

  let query = supabase
    .from("members")
    .select("student_id, name, phone")
    .eq("library_id", libraryId)
    .eq("phone", normalized)
    .order("student_id", { ascending: true });

  if (excludeStudentId !== undefined) {
    query = query.neq("student_id", excludeStudentId);
  }

  const { data } = await query;
  return data || [];
}

/**
 * Look up an existing member in a library by normalized 10-digit phone.
 * If name is provided, prefers an exact name match first.
 */
export async function findMemberByPhone(
  supabase: SupabaseClient,
  libraryId: string,
  phone: string,
  excludeStudentId?: number,
  preferredName?: string | null
): Promise<PhoneMemberMatch | null> {
  const matches = await findMembersByPhone(supabase, libraryId, phone, excludeStudentId);
  if (matches.length === 0) return null;
  if (preferredName) {
    const exact = matches.find((m) => namesMatch(m.name, preferredName));
    if (exact) return exact;
  }
  return matches[0];
}
