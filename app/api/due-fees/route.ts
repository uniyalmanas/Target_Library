import { getTodayIST, computeEndDate } from "@/lib/dates";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { resolveLibraryId, isDemoSlug } from "@/lib/tenant";
import { getDemoDueFees } from "@/lib/demoData";
import { requireStaff } from "@/lib/serverAuth";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");

    if (isDemoSlug(slug)) {
      return NextResponse.json(getDemoDueFees());
    }

    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff authorization required." }, { status: auth.status || 401 });
    }

    let libraryId: string;
    try {
      libraryId = await resolveLibraryId(slug, auth.session);
    } catch {
      return NextResponse.json({ error: "Library not found" }, { status: 404 });
    }

    const today = getTodayIST();
    const todayTime = new Date(`${today}T00:00:00`).getTime();

    // 45-day cutoff window to ignore legacy archived receipts
    const cutoffDate = computeEndDate(today, -45);

    // Fetch active & overdue receipts in parallel
    const activeQuery = supabase
      .from("receipts")
      .select("receipt_no, student_id, seat_id, subscription_type, shift_type, is_vacated, end_date")
      .gte("end_date", today)
      .neq("is_vacated", true)
      .eq("library_id", libraryId);

    const overdueQuery = supabase
      .from("receipts")
      .select(
        "receipt_no, student_id, seat_id, subscription_type, shift_type, has_sheet, amount_paid, start_date, end_date, is_vacated, created_at, members(student_id, name, phone, aadhar_no), seats(seat_id, seat_number)"
      )
      .lt("end_date", today)
      .gte("end_date", cutoffDate)
      .neq("is_vacated", true)
      .eq("library_id", libraryId)
      .order("end_date", { ascending: false });

    const [activeRes, initialOverdueRes]: [any, any] = await Promise.all([activeQuery, overdueQuery]);
    let overdueRes: any = initialOverdueRes;
    let activeReceipts = activeRes.data;
    let activeError = activeRes.error;

    if (activeError && (activeError.code === "42703" || activeError.message?.includes("is_vacated"))) {
      const fallback = await supabase
        .from("receipts")
        .select("receipt_no, student_id, seat_id, subscription_type, shift_type, end_date")
        .gte("end_date", today)
        .eq("library_id", libraryId);
      activeReceipts = fallback.data as any;
      activeError = fallback.error;
    }

    if (activeError) {
      console.error("GET /api/due-fees active count error:", activeError);
      return NextResponse.json({ error: "Failed to load due-fees summary" }, { status: 500 });
    }

    const validActive: any[] = (activeReceipts ?? []).filter((r: any) => r.is_vacated !== true);

    if (overdueRes.error && (overdueRes.error.code === "42703" || overdueRes.error.message?.includes("is_vacated"))) {
      overdueRes = await supabase
        .from("receipts")
        .select(
          "receipt_no, student_id, seat_id, subscription_type, shift_type, has_sheet, amount_paid, start_date, end_date, created_at, members(student_id, name, phone, aadhar_no), seats(seat_id, seat_number)"
        )
        .lt("end_date", today)
        .gte("end_date", cutoffDate)
        .eq("library_id", libraryId)
        .order("end_date", { ascending: false });
    }

    if (overdueRes.error) {
      console.error("GET /api/due-fees overdue query error:", overdueRes.error);
      return NextResponse.json({ error: "Failed to load due-fees summary" }, { status: 500 });
    }

    // Sort all overdue candidate receipts strictly with newest end_date and newest created_at first
    const allOverdueCandidates = [...(overdueRes.data ?? [])].sort((a: any, b: any) => {
      const endCmp = (b.end_date || "").localeCompare(a.end_date || "");
      if (endCmp !== 0) return endCmp;
      return (b.created_at || "").localeCompare(a.created_at || "");
    });

    // Pre-index active students and seats for O(1) conflict lookups
    const activeStudentIds = new Set<number>();
    const activeBySeat = new Map<number, any[]>();
    for (const a of validActive) {
      activeStudentIds.add(a.student_id);
      if (a.seat_id != null) {
        const list = activeBySeat.get(a.seat_id);
        if (list) list.push(a);
        else activeBySeat.set(a.seat_id, [a]);
      }
    }

    // Filter out receipts that have already been renewed or replaced by an active receipt,
    // and ensure that if a student's latest receipt was vacated, historical receipts never resurrect as "due".
    const filteredOverdue: any[] = [];
    const seenStudentAndSeat = new Set<string>();

    for (const r of allOverdueCandidates) {
      const specificKey = `${r.student_id}-${r.seat_id}-${r.shift_type || "default"}`;
      const generalKey = `${r.student_id}-${r.seat_id}`;

      // If we already saw a newer receipt for this student on this seat, this receipt is an older/superseded renewal.
      if (seenStudentAndSeat.has(specificKey) || seenStudentAndSeat.has(generalKey)) {
        continue;
      }

      // Mark this student & seat as seen so NO older historical receipts can ever be processed
      seenStudentAndSeat.add(specificKey);
      seenStudentAndSeat.add(generalKey);

      // If the latest receipt for this student & seat is officially vacated, the student has left!
      // They are not due for renewal, so skip them completely.
      if (r.is_vacated === true) {
        continue;
      }

      // If student has an active receipt anywhere, they have renewed!
      if (activeStudentIds.has(r.student_id)) continue;

      // If seat has an active receipt for the same shift or full day, seat is re-allocated
      // Floating seat students share virtual seat #9999, so other active floating students must NOT hide overdue ones
      const isFloating =
        r.shift_type === "floating" || (r.seats as any)?.seat_number === 9999;
      const seatActives = isFloating ? [] : activeBySeat.get(r.seat_id) || [];
      const seatHasConflict = seatActives.some((a) => {
        if (a.subscription_type === "full_day" || r.subscription_type === "full_day") return true;
        if (a.shift_type && r.shift_type && a.shift_type === r.shift_type) return true;
        return false;
      });
      if (seatHasConflict) continue;

      const endDateTime = new Date(`${r.end_date}T00:00:00`).getTime();
      const daysOverdue = Math.max(1, Math.ceil((todayTime - endDateTime) / (1000 * 60 * 60 * 24)));

      filteredOverdue.push({
        receipt_no: r.receipt_no,
        student_id: r.student_id,
        seat_id: r.seat_id,
        seat_number: (r.seats as any)?.seat_number || r.seat_id,
        student_name: (r.members as any)?.name || "Unknown Member",
        student_phone: (r.members as any)?.phone || null,
        aadhar_no: (r.members as any)?.aadhar_no || null,
        subscription_type: r.subscription_type,
        shift_type: r.shift_type,
        has_sheet: !!r.has_sheet,
        amount_paid: Number(r.amount_paid) || 0,
        start_date: r.start_date,
        end_date: r.end_date,
        days_overdue: daysOverdue,
        is_vacated: !!r.is_vacated,
        created_at: r.created_at,
      });
    }

    // Sort by days_overdue descending (most urgent first)
    filteredOverdue.sort((a, b) => b.days_overdue - a.days_overdue);

    // Compute summary metrics
    const totalDue = filteredOverdue.length;
    const days1to3 = filteredOverdue.filter((r) => r.days_overdue <= 3).length;
    const days4to7 = filteredOverdue.filter((r) => r.days_overdue > 3 && r.days_overdue <= 7).length;
    const days7Plus = filteredOverdue.filter((r) => r.days_overdue > 7).length;
    const estimatedPendingFees = filteredOverdue.reduce((sum, r) => sum + r.amount_paid, 0);

    return NextResponse.json({
      summary: {
        total_due: totalDue,
        days_1_to_3: days1to3,
        days_4_to_7: days4to7,
        days_7_plus: days7Plus,
        estimated_pending_fees: estimatedPendingFees,
      },
      candidates: filteredOverdue,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
