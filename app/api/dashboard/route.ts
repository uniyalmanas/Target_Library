import { getTodayIST, computeEndDate } from "@/lib/dates";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug, getLibrarySettings, resolveLibraryId, DEFAULT_SHIFTS } from "@/lib/tenant";
import { ShiftConfig } from "@/lib/types";
import { getShiftNameWithTiming, sortShiftsChronologically } from "@/lib/shifts";
import { requireOwner } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
};

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");

    // Server-side Owner authorization check
    const auth = requireOwner(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Unauthorized access to financial data" }, { status: auth.status || 401 });
    }

    let libraryId: string;
    let configuredTotalSeats: number | null = null;
    let librarySettings: any = null;

    if (slug) {
      try {
        const library = await getLibraryBySlug(slug);
        libraryId = library.id;
        librarySettings = await getLibrarySettings(library.id);
        if (librarySettings?.total_seats) {
          configuredTotalSeats = librarySettings.total_seats;
        }
      } catch {
        return NextResponse.json({ error: "Library not found" }, { status: 404 });
      }
    } else {
      libraryId = await resolveLibraryId(null, auth.session);
      librarySettings = await getLibrarySettings(libraryId);
      if (librarySettings?.total_seats) {
        configuredTotalSeats = librarySettings.total_seats;
      }
    }

    // Timezone-safe date calculations
    const todayStr = getTodayIST();
    const [todayYear, todayMonthNum] = todayStr.split("-").map(Number);
    const todayMonth = String(todayMonthNum).padStart(2, "0");
    const in7Str = computeEndDate(todayStr, 7);

    // Get physical seats for this library (handles both 1..N synthetic seats and auto-incremented seat_id rows in other branches)
    const { data: branchSeatsData } = await supabase
      .from("seats")
      .select("seat_id, seat_number")
      .eq("library_id", libraryId)
      .order("seat_number", { ascending: true });

    const physicalSeats = (branchSeatsData ?? []).filter((s: any) => s.seat_number !== 9999);
    let totalSeats = configuredTotalSeats;
    if (!totalSeats) {
      totalSeats = physicalSeats.length || 50;
    }

    const cappedPhysicalSeats =
      configuredTotalSeats && physicalSeats.length > configuredTotalSeats
        ? physicalSeats.slice(0, configuredTotalSeats)
        : physicalSeats;
    const validSeatIds = new Set<number>(cappedPhysicalSeats.map((s: any) => Number(s.seat_id)));

    // Fetch receipts strictly for this library (paginated to bypass Supabase 1000-row default cap)
    const selectAttempts = [
      "receipt_no, student_id, seat_id, amount_paid, start_date, end_date, subscription_type, shift_type, is_vacated, is_cancelled, verification_status, created_at",
      "receipt_no, student_id, seat_id, amount_paid, start_date, end_date, subscription_type, shift_type, is_vacated, verification_status, created_at",
      "receipt_no, student_id, seat_id, amount_paid, start_date, end_date, subscription_type, shift_type, is_vacated, is_cancelled, created_at",
      "receipt_no, student_id, seat_id, amount_paid, start_date, end_date, subscription_type, shift_type, is_vacated, created_at",
      "receipt_no, student_id, seat_id, amount_paid, start_date, end_date, subscription_type, shift_type, created_at",
    ];

    let receipts: any[] = [];
    let receiptsError: any = null;
    const pageSize = 1000;

    for (const selectCols of selectAttempts) {
      const collected: any[] = [];
      let attemptError: any = null;
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from("receipts")
          .select(selectCols)
          .eq("library_id", libraryId)
          .order("receipt_no", { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) {
          attemptError = error;
          break;
        }
        if (data && data.length > 0) {
          collected.push(...data);
        }
        if (!data || data.length < pageSize) {
          break;
        }
        from += pageSize;
      }

      if (!attemptError) {
        receipts = collected;
        receiptsError = null;
        break;
      }

      receiptsError = attemptError;
      if (attemptError.code !== "42703" && !attemptError.message?.includes("column")) {
        break;
      }
    }

    if (receiptsError) {
      console.error("GET /api/dashboard receipts error:", receiptsError);
      return NextResponse.json({ error: "Failed to load dashboard" }, { status: 500, headers: NO_STORE_HEADERS });
    }

    const safeReceipts = receipts.filter((r: any) => r.is_cancelled !== true);

    // Cutoff for overdue candidate tracking (45 days)
    const cutoffDateStr = computeEndDate(todayStr, -45);

    // 1. Active & Seat-Held Receipts (matching /api/seats logic so Occupied/Free match the Desk Grid & Roster)
    const activeReceipts = safeReceipts.filter((r) => r.end_date >= todayStr && r.is_vacated !== true);
    // Floating receipts (and virtual seat 9999) are flexible admissions without a physical desk reservation
    const isFloatingReceipt = (r: any) =>
      r.shift_type === "floating" || r.seat_id == null || Number(r.seat_id) === 9999;
    const floatingCount = activeReceipts.filter((r) => isFloatingReceipt(r)).length;

    const relevantDeskReceipts = safeReceipts
      .filter((r) => !isFloatingReceipt(r) && r.end_date >= cutoffDateStr)
      .sort((a: any, b: any) => {
        const endCmp = (b.end_date || "").localeCompare(a.end_date || "");
        if (endCmp !== 0) return endCmp;
        return (Number(b.receipt_no) || 0) - (Number(a.receipt_no) || 0);
      });

    const seenStudentSeat = new Set<string>();
    const vacatedStudentSeat = new Set<string>();
    for (const r of relevantDeskReceipts) {
      const key = `${r.student_id}-${r.seat_id}`;
      if (!seenStudentSeat.has(key)) {
        seenStudentSeat.add(key);
        if (r.is_vacated === true) {
          vacatedStudentSeat.add(key);
        }
      }
    }

    const occupiedSeatIds = new Set<number>();
    for (const r of relevantDeskReceipts) {
      if (r.is_vacated === true) continue;
      if (vacatedStudentSeat.has(`${r.student_id}-${r.seat_id}`)) continue;
      const seatId = Number(r.seat_id);
      if (validSeatIds.size > 0) {
        if (!validSeatIds.has(seatId)) continue;
      } else if (totalSeats && (seatId < 1 || seatId > totalSeats)) {
        continue;
      }
      occupiedSeatIds.add(seatId);
    }

    const occupied = occupiedSeatIds.size;
    const free = Math.max(0, (totalSeats ?? 0) - occupied);

    // 2. Overdue receipts (Due Fees) — deduplicated per student/seat & excluding renewed/reallocated
    const overdueCandidates = safeReceipts
      .filter((r) => r.end_date < todayStr && r.end_date >= cutoffDateStr)
      .sort((a: any, b: any) => {
        const endCmp = (b.end_date || "").localeCompare(a.end_date || "");
        if (endCmp !== 0) return endCmp;
        return (b.created_at || "").localeCompare(a.created_at || "");
      });

    const seenStudentAndSeat = new Set<string>();
    let dueFeesCount = 0;
    for (const r of overdueCandidates) {
      const specificKey = `${r.student_id}-${r.seat_id}-${r.shift_type || "default"}`;
      const generalKey = `${r.student_id}-${r.seat_id}`;
      if (seenStudentAndSeat.has(specificKey) || seenStudentAndSeat.has(generalKey)) continue;
      seenStudentAndSeat.add(specificKey);
      seenStudentAndSeat.add(generalKey);

      if (r.is_vacated === true) continue;
      if (activeReceipts.some((a) => a.student_id === r.student_id)) continue;

      const isFloating = isFloatingReceipt(r);
      const seatHasConflict =
        !isFloating &&
        activeReceipts.some((a) => {
          if (a.seat_id !== r.seat_id) return false;
          if (a.subscription_type === "full_day" || r.subscription_type === "full_day") return true;
          if (a.shift_type && r.shift_type && a.shift_type === r.shift_type) return true;
          return false;
        });
      if (seatHasConflict) continue;

      dueFeesCount += 1;
    }

    // 2. Expiring in 7 Days
    const expiringSoon = activeReceipts.filter((r) => r.end_date <= in7Str).length;

    // Only receipts marked verification_status === "verified" count as Official Earnings
    // (falls back to all non-cancelled receipts only if verification_status column is not yet migrated)
    const officialReceipts = safeReceipts.filter(
      (r) => !("verification_status" in r) || r.verification_status === "verified"
    );
    const pendingVerificationReceipts = safeReceipts.filter(
      (r) => "verification_status" in r && r.verification_status !== "verified" && r.verification_status !== "flagged"
    );
    const pendingVerificationRevenue = pendingVerificationReceipts.reduce(
      (sum, r) => sum + Number(r.amount_paid),
      0
    );

    // 3. Current month official revenue (strictly within current IST calendar month)
    const currentMonthPrefix = `${todayYear}-${todayMonth}-`;
    const monthReceipts = officialReceipts.filter((r) => (r.start_date || "").startsWith(currentMonthPrefix));
    const monthRevenue = monthReceipts.reduce((sum, r) => sum + Number(r.amount_paid), 0);

    // 4. Lifetime official collections
    const lifetimeRevenue = officialReceipts.reduce((sum, r) => sum + Number(r.amount_paid), 0);

    // 5. Active monthly run rate
    const activeMonthlyRevenue = activeReceipts.reduce((sum, r) => sum + Number(r.amount_paid), 0);

    // 6. Revenue trend (Last 6 Months in IST)
    const sixMonthsStartDate = new Date(todayYear, todayMonthNum - 1 - 5, 1);
    const sixMonthsAgoYear = sixMonthsStartDate.getFullYear();
    const sixMonthsAgoMonth = String(sixMonthsStartDate.getMonth() + 1).padStart(2, "0");
    const sixMonthsAgoStart = `${sixMonthsAgoYear}-${sixMonthsAgoMonth}-01`;

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const revenueTrendMap = new Map<string, number>();

    // Pre-populate trend months keys
    for (let i = 5; i >= 0; i--) {
      const d = new Date(todayYear, todayMonthNum - 1 - i, 1);
      const key = `${months[d.getMonth()]} ${d.getFullYear()}`;
      revenueTrendMap.set(key, 0);
    }

    const trendReceipts = officialReceipts.filter((r) => r.start_date >= sixMonthsAgoStart);
    for (const r of trendReceipts) {
      const parts = r.start_date.split("-");
      if (parts.length >= 2) {
        const monthIndex = Number(parts[1]) - 1;
        const year = parts[0];
        const key = `${months[monthIndex]} ${year}`;
        if (revenueTrendMap.has(key)) {
          revenueTrendMap.set(key, (revenueTrendMap.get(key) || 0) + Number(r.amount_paid));
        }
      }
    }

    const revenueTrend = Array.from(revenueTrendMap.entries()).map(([month, revenue]) => ({
      month,
      revenue,
    }));

    // 7. Monthly detailed breakdown table
    const monthlyBreakdownMap = new Map<string, { total: number; count: number; sortKey: string }>();
    for (const r of officialReceipts) {
      const parts = r.start_date.split("-");
      if (parts.length >= 2) {
        const monthIndex = Number(parts[1]) - 1;
        const year = parts[0];
        const monthName = months[monthIndex];
        const displayKey = `${monthName} ${year}`;
        const sortKey = `${year}-${parts[1]}`;
        
        const current = monthlyBreakdownMap.get(displayKey) || { total: 0, count: 0, sortKey };
        current.total += Number(r.amount_paid);
        current.count += 1;
        monthlyBreakdownMap.set(displayKey, current);
      }
    }

    const monthlyBreakdown = Array.from(monthlyBreakdownMap.entries())
      .map(([month, data]) => ({
        month,
        total: data.total,
        count: data.count,
        sortKey: data.sortKey,
      }))
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey));

    // 8. Dynamic Shift Counts (Active occupancy per shift)
    const rawShifts: ShiftConfig[] =
      librarySettings?.shifts_config && librarySettings.shifts_config.length > 0
        ? librarySettings.shifts_config
        : DEFAULT_SHIFTS;
    const configuredShifts: ShiftConfig[] = sortShiftsChronologically(rawShifts);

    let fullDayCount = 0;
    const dynamicCounts: Record<string, number> = {};

    for (const r of activeReceipts) {
      if (r.subscription_type === "full_day") {
        fullDayCount++;
      } else {
        const sid = r.shift_type || "other";
        dynamicCounts[sid] = (dynamicCounts[sid] || 0) + 1;
        if (sid === "morning") dynamicCounts["shift_1"] = (dynamicCounts["shift_1"] || 0) + 1;
        if (sid === "evening") dynamicCounts["shift_2"] = (dynamicCounts["shift_2"] || 0) + 1;
      }
    }

    const shiftBreakdown: Array<{ id: string; name: string; count: number }> = [];
    const fullDayShift = configuredShifts.find((s) => s.id === "full_day");
    shiftBreakdown.push({
      id: "full_day",
      name: fullDayShift ? getShiftNameWithTiming(fullDayShift) : "Full Day Pass",
      count: fullDayCount,
    });

    for (const s of configuredShifts.filter((s) => s.id !== "full_day")) {
      const count = dynamicCounts[s.id] || 0;
      shiftBreakdown.push({
        id: s.id,
        name: getShiftNameWithTiming(s),
        count,
      });
    }

    const shiftCounts = {
      full_day: fullDayCount,
      shift_1: dynamicCounts["shift_1"] || 0,
      shift_2: dynamicCounts["shift_2"] || 0,
      shift_3: dynamicCounts["shift_3"] || 0,
      ...dynamicCounts,
    };

    // 9. Hourly load profiles - dynamically generated from the library's configured shifts
    const nonFullDayShifts = configuredShifts.filter((s) => s.id !== "full_day");
    const hourlyOccupancy =
      nonFullDayShifts.length > 0
        ? nonFullDayShifts.map((s) => ({
            period: getShiftNameWithTiming(s),
            count: fullDayCount + (dynamicCounts[s.id] || 0),
          }))
        : [{ period: "Full Day Access", count: fullDayCount }];

    return NextResponse.json(
      {
        totalSeats: totalSeats ?? 0,
        occupied,
        free,
        floatingCount,
        expiringSoon,
        dueFeesCount,
        monthRevenue,
        lifetimeRevenue,
        pendingVerificationRevenue,
        pendingVerificationCount: pendingVerificationReceipts.length,
        activeMonthlyRevenue,
        revenueTrend,
        monthlyBreakdown,
        shiftCounts,
        shiftBreakdown,
        hourlyOccupancy,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("GET /api/dashboard error:", err);
    return NextResponse.json({ error: "Failed to load dashboard" }, { status: 500 });
  }
}
