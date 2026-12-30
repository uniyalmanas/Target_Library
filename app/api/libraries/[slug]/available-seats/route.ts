import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getTodayIST, computeEndDate } from "@/lib/dates";
import {
  DEFAULT_SHIFTS,
  getLibraryBySlug,
  getLibrarySettings,
  isDemoSlug,
} from "@/lib/tenant";
import { getDemoSeats } from "@/lib/demoData";
import { doShiftsClash, sortShiftsChronologically } from "@/lib/shifts";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * GET /api/libraries/[slug]/available-seats?subscription_type=half_day&shift_type=shift_1
 * Public zero-PII endpoint that returns currently free seat numbers for student website booking.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const { searchParams } = new URL(req.url);
    const subscriptionType =
      searchParams.get("subscription_type") === "full_day" ? "full_day" : "half_day";
    const shiftType = searchParams.get("shift_type") || null;

    if (isDemoSlug(slug)) {
      const demoSeats = getDemoSeats();
      const freeSeats = demoSeats
        .filter((s: any) => s.status === "free" || s.status === "available")
        .map((s: any) => Number(s.seat_number))
        .filter((n: number) => Number.isFinite(n) && n > 0)
        .sort((a: number, b: number) => a - b);
      return NextResponse.json({
        total_seats: demoSeats.length,
        free_seats: freeSeats,
        occupied_count: demoSeats.length - freeSeats.length,
      });
    }

    const library = await getLibraryBySlug(slug);
    const today = getTodayIST();
    const cutoffDate = computeEndDate(today, -45);

    const [settings, seatsRes, receiptsRes] = await Promise.all([
      getLibrarySettings(library.id),
      supabase
        .from("seats")
        .select("seat_id, seat_number")
        .eq("library_id", library.id)
        .order("seat_number", { ascending: true }),
      supabase
        .from("receipts")
        .select(
          "receipt_no, student_id, seat_id, subscription_type, shift_type, start_date, end_date, is_vacated, is_cancelled"
        )
        .eq("library_id", library.id)
        .gte("end_date", cutoffDate),
    ]);

    const totalSeats = settings?.total_seats || seatsRes.data?.length || 50;
    const shiftsConfig = sortShiftsChronologically(
      settings?.shifts_config && settings.shifts_config.length > 0
        ? settings.shifts_config
        : DEFAULT_SHIFTS
    );

    const seatNumbers = Array.from({ length: totalSeats }, (_, i) => i + 1);
    const seatIdToNumber = new Map<number, number>();
    for (const s of seatsRes.data || []) {
      const sId = Number((s as any).seat_id);
      const sNum = Number((s as any).seat_number);
      if (Number.isFinite(sId) && Number.isFinite(sNum)) {
        seatIdToNumber.set(sId, sNum);
      }
    }

    let relevantReceipts: any[] = receiptsRes.data || [];
    if (receiptsRes.error) {
      // Graceful fallback if optional columns like is_cancelled don't exist
      const fallback = await supabase
        .from("receipts")
        .select("receipt_no, student_id, seat_id, subscription_type, shift_type, start_date, end_date, is_vacated")
        .eq("library_id", library.id)
        .gte("end_date", cutoffDate);
      relevantReceipts = fallback.data || [];
    }

    // Match GET /api/seats exactly: sort by receipt_no desc so newer backdated receipts
    // are never masked by older vacated receipts, and exclude overdue/occupied seats.
    const sortedReceipts = [...relevantReceipts].sort((a: any, b: any) => {
      const recCmp = (Number(b.receipt_no) || 0) - (Number(a.receipt_no) || 0);
      if (recCmp !== 0) return recCmp;
      return (b.end_date || "").localeCompare(a.end_date || "");
    });

    const seenStudentSeat = new Set<string>();
    const vacatedStudentSeat = new Set<string>();
    for (const r of sortedReceipts) {
      if (r.shift_type === "floating") continue;
      const key = `${r.student_id}-${r.seat_id}`;
      if (!seenStudentSeat.has(key)) {
        seenStudentSeat.add(key);
        if (r.is_vacated === true || r.is_cancelled === true) {
          vacatedStudentSeat.add(key);
        }
      }
    }

    const occupiedSeatNumbers = new Set<number>();

    for (const r of sortedReceipts) {
      if (r.is_vacated === true || r.is_cancelled === true) continue;
      if (r.shift_type === "floating") continue;
      const studentSeatKey = `${r.student_id}-${r.seat_id}`;
      if (vacatedStudentSeat.has(studentSeatKey)) continue;

      const seatNum = seatIdToNumber.get(Number(r.seat_id)) ?? Number(r.seat_id);
      if (!Number.isFinite(seatNum) || seatNum <= 0) continue;

      // Any non-vacated overdue seat (end_date < today) is Blue (Overdue), NOT Green (Free)
      if (r.end_date && r.end_date < today) {
        occupiedSeatNumbers.add(seatNum);
        continue;
      }

      if (r.start_date && r.start_date > today) continue;

      if (subscriptionType === "full_day" || r.subscription_type === "full_day") {
        occupiedSeatNumbers.add(seatNum);
        continue;
      }

      if (doShiftsClash(r.shift_type, shiftType, shiftsConfig)) {
        occupiedSeatNumbers.add(seatNum);
      }
    }

    const freeSeats = seatNumbers.filter((num) => !occupiedSeatNumbers.has(num));

    return NextResponse.json(
      {
        total_seats: totalSeats,
        free_seats: freeSeats,
        occupied_count: occupiedSeatNumbers.size,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load available seats" },
      { status: 500 }
    );
  }
}
