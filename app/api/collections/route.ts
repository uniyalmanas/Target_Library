import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { resolveLibraryId, isDemoSlug } from "@/lib/tenant";
import { getDemoCollections } from "@/lib/demoData";
import { requireStaff } from "@/lib/serverAuth";
import { logAuditEvent } from "@/lib/auditLog";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date");
    const slug = searchParams.get("slug");

    if (isDemoSlug(slug)) {
      return NextResponse.json(getDemoCollections(dateParam));
    }

    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff authorization required." }, { status: auth.status || 401 });
    }

    // Compute target date in Indian Standard Time (IST) if not provided
    let targetDate = dateParam;
    if (!targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      const now = new Date();
      targetDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
    }

    // Convert IST day boundaries to UTC for querying created_at
    const startUTC = new Date(`${targetDate}T00:00:00+05:30`).toISOString();
    const endUTC = new Date(`${targetDate}T23:59:59.999+05:30`).toISOString();

    let libraryId: string;
    try {
      libraryId = await resolveLibraryId(slug, auth.session);
    } catch {
      return NextResponse.json({ error: "Library not found" }, { status: 404 });
    }

    // Query receipts on this day
    const query = supabase
      .from("receipts")
      .select(`
        receipt_no,
        student_id,
        seat_id,
        subscription_type,
        shift_type,
        has_sheet,
        amount_paid,
        expected_amount,
        fee_note,
        payment_mode,
        cash_amount,
        online_amount,
        verification_status,
        verified_at,
        verified_by,
        verification_note,
        start_date,
        end_date,
        is_cancelled,
        created_at,
        members (
          name,
          phone,
          date_of_joining
        ),
        seats (
          seat_number
        )
      `)
      .gte("created_at", startUTC)
      .lte("created_at", endUTC)
      .eq("library_id", libraryId)
      .order("created_at", { ascending: false });

    let { data: receipts, error: receiptsError } = await query;

    // Fallback if payment_mode or verification_status columns do not exist on DB yet
    if (
      receiptsError &&
      (receiptsError.code === "42703" ||
        receiptsError.message?.includes("payment_mode") ||
        receiptsError.message?.includes("cash_amount") ||
        receiptsError.message?.includes("online_amount") ||
        receiptsError.message?.includes("expected_amount") ||
        receiptsError.message?.includes("fee_note") ||
        receiptsError.message?.includes("is_cancelled") ||
        receiptsError.message?.includes("verification_status"))
    ) {
      const retryQuery = supabase
        .from("receipts")
        .select(`
          receipt_no,
          student_id,
          seat_id,
          subscription_type,
          shift_type,
          has_sheet,
          amount_paid,
          start_date,
          end_date,
          created_at,
          members (
            name,
            phone,
            date_of_joining
          ),
          seats (
            seat_number
          )
        `)
        .gte("created_at", startUTC)
        .lte("created_at", endUTC)
        .eq("library_id", libraryId)
        .order("created_at", { ascending: false });

      const retry = await retryQuery;
      receipts = retry.data as any;
      receiptsError = retry.error;
    }

    if (receiptsError) {
      console.error("GET /api/collections receipts error:", receiptsError);
      return NextResponse.json({ error: "Failed to load collections" }, { status: 500 });
    }

    const safeReceipts = (receipts || []).filter((r: any) => !r.is_cancelled);

    // Determine whether each receipt is a New Admission or a Renewal
    const studentIds = [...new Set(safeReceipts.map((r) => r.student_id))];
    const earliestReceiptMap = new Map<number, number>();

    if (studentIds.length > 0) {
      const earliestQuery = supabase
        .from("receipts")
        .select("receipt_no, student_id, created_at")
        .in("student_id", studentIds)
        .eq("library_id", libraryId)
        .order("created_at", { ascending: true });

      const { data: allReceiptsForStudents } = await earliestQuery;

      (allReceiptsForStudents || []).forEach((r) => {
        if (!earliestReceiptMap.has(r.student_id)) {
          earliestReceiptMap.set(r.student_id, r.receipt_no);
        }
      });
    }

    let totalCollected = 0;
    let cashCollected = 0;
    let onlineCollected = 0;
    let cashCount = 0;
    let onlineCount = 0;
    let newAdmissionsCount = 0;
    let renewalsCount = 0;
    let withSheetCount = 0;
    let verifiedCollected = 0;
    let pendingVerificationCollected = 0;
    let flaggedCollected = 0;
    let verifiedCount = 0;
    let pendingVerificationCount = 0;
    let flaggedCount = 0;

    const shiftCounts: Record<string, number> = {
      full_day: 0,
      shift_1: 0,
      shift_2: 0,
      shift_3: 0,
    };

    const formattedList = safeReceipts.map((r) => {
      const amount = Number(r.amount_paid) || 0;
      totalCollected += amount;

      const rawMode = (r as any).payment_mode;
      const mode = rawMode === "online" ? "online" : rawMode === "split" ? "split" : "cash";
      const rawStatus = (r as any).verification_status;
      const verificationStatus: "pending" | "verified" | "flagged" =
        rawStatus === "verified" || rawStatus === "flagged" ? rawStatus : "pending";

      if (verificationStatus === "verified") {
        verifiedCollected += amount;
        verifiedCount++;
      } else if (verificationStatus === "flagged") {
        flaggedCollected += amount;
        flaggedCount++;
      } else {
        pendingVerificationCollected += amount;
        pendingVerificationCount++;
      }
      if (mode === "split") {
        const cAmt = Number((r as any).cash_amount) || 0;
        const oAmt = Number((r as any).online_amount) || 0;
        cashCollected += cAmt;
        onlineCollected += oAmt;
        if (cAmt > 0) cashCount++;
        if (oAmt > 0) onlineCount++;
      } else if (mode === "online") {
        onlineCollected += amount;
        onlineCount++;
      } else {
        cashCollected += amount;
        cashCount++;
      }

      const isNew = earliestReceiptMap.get(r.student_id) === r.receipt_no;
      if (isNew) {
        newAdmissionsCount++;
      } else {
        renewalsCount++;
      }

      if (r.has_sheet) {
        withSheetCount++;
      }

      if (r.subscription_type === "full_day") {
        shiftCounts.full_day = (shiftCounts.full_day || 0) + 1;
      } else {
        const sid = r.shift_type || "unassigned";
        shiftCounts[sid] = (shiftCounts[sid] || 0) + 1;
        if (sid === "morning") shiftCounts.shift_1 = (shiftCounts.shift_1 || 0) + 1;
        if (sid === "evening") shiftCounts.shift_2 = (shiftCounts.shift_2 || 0) + 1;
      }

      // Format payment time in IST
      let timeFormatted = "";
      if (r.created_at) {
        try {
          timeFormatted = new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          }).format(new Date(r.created_at));
        } catch {
          timeFormatted = r.created_at.substring(11, 16);
        }
      }

      const memberObj = Array.isArray(r.members) ? r.members[0] : r.members;
      const seatObj = Array.isArray(r.seats) ? r.seats[0] : r.seats;

      return {
        receipt_no: r.receipt_no,
        student_id: r.student_id,
        student_name: memberObj?.name || `Student #${r.student_id}`,
        student_phone: memberObj?.phone || null,
        seat_id: r.seat_id,
        seat_number: seatObj?.seat_number || r.seat_id,
        subscription_type: r.subscription_type,
        shift_type: r.shift_type,
        has_sheet: r.has_sheet,
        amount_paid: amount,
        expected_amount: (r as any).expected_amount ?? null,
        fee_note: (r as any).fee_note ?? null,
        payment_mode: mode,
        cash_amount: (r as any).cash_amount ?? null,
        online_amount: (r as any).online_amount ?? null,
        verification_status: verificationStatus,
        verified_at: (r as any).verified_at ?? null,
        verified_by: (r as any).verified_by ?? null,
        verification_note: (r as any).verification_note ?? null,
        start_date: r.start_date,
        end_date: r.end_date,
        created_at: r.created_at,
        payment_time: timeFormatted,
        is_new_admission: isNew,
      };
    });

    // Also fetch pending online bookings & seat renewals (admission_requests) for manual verification
    let pendingOnlineRequests: any[] = [];
    try {
      const { data: pendingReqs } = await supabase
        .from("admission_requests")
        .select(
          "id, student_name, student_phone, subscription_type, shift_type, has_sheet, amount_paid, payment_mode, utr_number, assigned_seat_id, created_at"
        )
        .eq("library_id", libraryId)
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      pendingOnlineRequests = pendingReqs || [];
    } catch {
      pendingOnlineRequests = [];
    }

    return NextResponse.json({
      date: targetDate,
      summary: {
        total_students: formattedList.length,
        unique_members: studentIds.length,
        total_collected: totalCollected,
        cash_collected: cashCollected,
        online_collected: onlineCollected,
        cash_count: cashCount,
        online_count: onlineCount,
        new_admissions_count: newAdmissionsCount,
        renewals_count: renewalsCount,
        with_sheet_count: withSheetCount,
        verified_collected: verifiedCollected,
        pending_verification_collected: pendingVerificationCollected,
        flagged_collected: flaggedCollected,
        verified_count: verifiedCount,
        pending_verification_count: pendingVerificationCount,
        flagged_count: flaggedCount,
        shift_counts: shiftCounts,
      },
      payments: formattedList,
      pending_online_requests: pendingOnlineRequests,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PATCH /api/collections
 * Verify or flag a daily fee receipt payment (Fee Verification tab)
 */
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { slug, receipt_no, receipt_nos, status, verification_note } = body;

    const bulkIds = Array.isArray(receipt_nos)
      ? receipt_nos.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
      : [];
    const singleId = receipt_no ? Number(receipt_no) : null;

    if ((!singleId && bulkIds.length === 0) || !["pending", "verified", "flagged"].includes(status)) {
      return NextResponse.json(
        { error: "Valid receipt_no (or receipt_nos) and status (pending | verified | flagged) are required." },
        { status: 400 }
      );
    }

    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Staff authorization required." },
        { status: auth.status || 401 }
      );
    }

    let libraryId: string;
    try {
      libraryId = await resolveLibraryId(slug, auth.session);
    } catch {
      return NextResponse.json({ error: "Library not found" }, { status: 404 });
    }

    const verifier =
      auth.session?.fullName ||
      auth.session?.username ||
      auth.session?.role ||
      "staff";

    const updatePayload = {
      verification_status: status,
      verified_at: status === "pending" ? null : new Date().toISOString(),
      verified_by: status === "pending" ? null : verifier,
      verification_note: typeof verification_note === "string" ? verification_note.trim() || null : null,
    };

    const targetIds = bulkIds.length > 0 ? bulkIds : [singleId!];
    const { data, error } = await supabase
      .from("receipts")
      .update(updatePayload)
      .in("receipt_no", targetIds)
      .eq("library_id", libraryId)
      .select("receipt_no, verification_status, verified_at, verified_by, verification_note");

    if (error) {
      if (error.code === "42703" || error.message?.includes("verification_status")) {
        return NextResponse.json(
          { error: "Fee verification columns not yet migrated. Please run supabase/ADD_FEE_VERIFICATION.sql in Supabase." },
          { status: 400 }
        );
      }
      console.error("PATCH /api/collections error:", error);
      return NextResponse.json({ error: "Failed to verify payment" }, { status: 500 });
    }

    await logAuditEvent(supabase, {
      libraryId,
      actorRole: auth.session?.role || "staff",
      action: "RECEIPT_EDITED",
      entityType: "receipt",
      entityId: targetIds[0],
      summary:
        targetIds.length > 1
          ? `Bulk fee verification for ${targetIds.length} receipts -> ${status.toUpperCase()}`
          : `Fee verification updated for Receipt #${targetIds[0]} -> ${status.toUpperCase()}`,
      afterData: updatePayload,
    });

    return NextResponse.json({
      success: true,
      receipt: Array.isArray(data) ? data[0] : data,
      updated_count: Array.isArray(data) ? data.length : 1,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
