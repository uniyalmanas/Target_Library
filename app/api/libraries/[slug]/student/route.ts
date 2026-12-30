import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug, getLibrarySettings } from "@/lib/tenant";
import { getStudentSession, isValidStudentPin, getPublicReviewerName } from "@/lib/studentAuth";
import { isMissingSchemaError } from "@/lib/reviews";
import { getTodayIST } from "@/lib/dates";

export const dynamic = "force-dynamic";

interface StudentReceiptRow {
  receipt_no: number;
  seat_id: number | null;
  subscription_type: string | null;
  shift_type: string | null;
  has_sheet: boolean | null;
  amount_paid: number | null;
  expected_amount?: number | null;
  payment_mode: string | null;
  utr_number?: string | null;
  start_date: string;
  end_date: string;
  is_vacated: boolean | null;
  created_at: string | null;
  seats?: { seat_number: number } | Array<{ seat_number: number }> | null;
}

/**
 * GET /api/libraries/[slug]/student
 * Requires verified student_session cookie matching this library slug.
 * Never exposes another student's data or unmasked sensitive columns.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const session = getStudentSession(req, slug);

    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to access your student account." },
        { status: 401 }
      );
    }

    const library = await getLibraryBySlug(slug);
    if (library.id !== session.libraryId) {
      return NextResponse.json({ error: "Session does not match this library." }, { status: 403 });
    }

    // Query explicit safe columns only — NEVER select("*")
    const { data: member, error: memErr } = await supabase
      .from("members")
      .select("student_id, name, phone, email, aadhar_no, date_of_joining, created_at, student_pin_updated_at")
      .eq("library_id", library.id)
      .eq("student_id", session.studentId)
      .maybeSingle();

    if (memErr && isMissingSchemaError(memErr)) {
      return NextResponse.json(
        { error: "Student accounts need the one-time database migration (ADD_STUDENT_ACCOUNTS_AND_REVIEWS.sql)." },
        { status: 503 }
      );
    }
    if (memErr) throw memErr;
    if (!member) {
      return NextResponse.json({ error: "Student record not found." }, { status: 404 });
    }

    const [receiptsResPrimary, pendingRes, reviewRes, settings] = await Promise.all([
      supabase
        .from("receipts")
        .select(
          "receipt_no, seat_id, subscription_type, shift_type, has_sheet, amount_paid, expected_amount, payment_mode, utr_number, start_date, end_date, is_vacated, created_at, seats(seat_number)"
        )
        .eq("library_id", library.id)
        .eq("student_id", member.student_id)
        .order("start_date", { ascending: false })
        .order("receipt_no", { ascending: false })
        .limit(40),
      member.phone
        ? supabase
            .from("admission_requests")
            .select("id, amount_paid, utr_number, status, subscription_type, shift_type, created_at")
            .eq("library_id", library.id)
            .eq("student_phone", member.phone)
            .eq("status", "pending")
            .order("created_at", { ascending: false })
            .limit(3)
        : Promise.resolve({ data: [] }),
      supabase
        .from("library_reviews")
        .select("id, rating, title, comment, display_name, exam_tag, owner_reply, owner_replied_at, is_hidden, created_at, updated_at")
        .eq("library_id", library.id)
        .eq("student_id", member.student_id)
        .maybeSingle(),
      getLibrarySettings(library.id).catch(() => null),
    ]);

    let receiptsRows = receiptsResPrimary.data as StudentReceiptRow[] | null;
    if (receiptsResPrimary.error) {
      // Fallback if optional columns (expected_amount, utr_number, payment_mode, is_vacated) are missing
      const fallback = await supabase
        .from("receipts")
        .select(
          "receipt_no, seat_id, subscription_type, shift_type, has_sheet, amount_paid, start_date, end_date, created_at, seats(seat_number)"
        )
        .eq("library_id", library.id)
        .eq("student_id", member.student_id)
        .order("start_date", { ascending: false })
        .order("receipt_no", { ascending: false })
        .limit(40);
      receiptsRows = (fallback.data || []) as StudentReceiptRow[];
    }

    const receipts = (receiptsRows || []).map((r) => {
      const seatObj = Array.isArray(r.seats) ? r.seats[0] : r.seats;
      return {
        ...r,
        id: String(r.receipt_no),
        seat_number: seatObj?.seat_number ?? r.seat_id ?? null,
      };
    });

    let activeSeat: { seat_number: number; seat_id: number | null } | null = null;
    let latestReceipt: (StudentReceiptRow & { seat_number: number | null }) | null = null;
    let daysRemaining = 0;
    let status: "active" | "expiring_soon" | "expired" | "pending_verification" | "not_found" = "expired";

    if (receipts.length > 0) {
      latestReceipt = receipts[0];
      if (latestReceipt.seat_number) {
        activeSeat = {
          seat_number: latestReceipt.seat_number,
          seat_id: latestReceipt.seat_id,
        };
      }

      const todayStr = getTodayIST();
      const endMs = new Date(`${latestReceipt.end_date}T00:00:00+05:30`).getTime();
      const todayMs = new Date(`${todayStr}T00:00:00+05:30`).getTime();
      daysRemaining = Math.ceil((endMs - todayMs) / (1000 * 60 * 60 * 24));

      if (latestReceipt.is_vacated || daysRemaining < 0) {
        status = "expired";
      } else if (daysRemaining <= 3) {
        status = "expiring_soon";
      } else {
        status = "active";
      }
    } else if ((pendingRes.data || []).length > 0) {
      status = "pending_verification";
    } else {
      status = "not_found";
    }

    const myReview =
      reviewRes.error && isMissingSchemaError(reviewRes.error) ? null : reviewRes.data || null;

    return NextResponse.json({
      success: true,
      authMethod: session.authMethod,
      library: {
        id: library.id,
        name: library.name,
        slug: library.slug,
        city: library.city,
        phone: library.phone,
        address: library.address,
        logo_url: library.logo_url,
        upi_id: library.upi_id ?? null,
        upi_name: library.upi_name ?? null,
      },
      settings: settings
        ? {
            shifts_config: settings.shifts_config,
            sections_config: settings.sections_config,
            website_config: settings.website_config
              ? {
                  timings: settings.website_config.timings,
                  amenities: settings.website_config.amenities,
                }
              : null,
          }
        : null,
      member: {
        student_id: member.student_id,
        name: member.name,
        default_display_name: getPublicReviewerName(member.name),
        phone: member.phone,
        email: member.email || null,
        has_pin: Boolean(member.student_pin_updated_at),
        aadhar_no: member.aadhar_no
          ? `•••• •••• ${String(member.aadhar_no).replace(/\D/g, "").slice(-4)}`
          : null,
        date_of_joining: member.date_of_joining,
        created_at: member.created_at,
      },
      activeSeat,
      latestReceipt,
      receipts,
      pendingAdmissions: pendingRes.data || [],
      daysRemaining,
      status,
      myReview,
      reviewsAvailable: !(reviewRes.error && isMissingSchemaError(reviewRes.error)),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load student account." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/libraries/[slug]/student
 * Authenticated student updates their own 4-6 digit portal PIN.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const session = getStudentSession(req, slug);
    if (!session) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const body = (await req.json()) as { pin?: string };
    if (!isValidStudentPin(body.pin)) {
      return NextResponse.json(
        { error: "PIN must be 4 to 6 numeric digits." },
        { status: 400 }
      );
    }

    const hash = await bcrypt.hash(body.pin.trim(), 10);
    const { error } = await supabase
      .from("members")
      .update({
        student_pin_hash: hash,
        student_pin_updated_at: new Date().toISOString(),
      })
      .eq("library_id", session.libraryId)
      .eq("student_id", session.studentId);

    if (error) {
      if (isMissingSchemaError(error)) {
        return NextResponse.json(
          { error: "Run ADD_STUDENT_ACCOUNTS_AND_REVIEWS.sql in Supabase first." },
          { status: 503 }
        );
      }
      throw error;
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update PIN." },
      { status: 500 }
    );
  }
}
