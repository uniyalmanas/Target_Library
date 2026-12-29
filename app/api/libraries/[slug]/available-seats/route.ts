import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getTodayIST } from "@/lib/dates";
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
          "receipt_no, seat_id, subscription_type, shift_type, start_date, end_date, is_vacated, is_cancelled"
        )
        .eq("library_id", library.id)
        .gte("end_date", today),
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

    let activeReceipts: any[] = receiptsRes.data || [];
    if (receiptsRes.error) {
      // Graceful fallback if optional columns like is_cancelled don't exist
      const fallback = await supabase
        .from("receipts")
        .select("receipt_no, seat_id, subscription_type, shift_type, start_date, end_date, is_vacated")
        .eq("library_id", library.id)
        .gte("end_date", today);
      activeReceipts = fallback.data || [];
    }

    const occupiedSeatNumbers = new Set<number>();

    for (const r of activeReceipts) {
      if (r.is_vacated === true || r.is_cancelled === true) continue;
      if (r.shift_type === "floating") continue;
      if (r.start_date && r.start_date > today) continue;

      const seatNum = seatIdToNumber.get(Number(r.seat_id)) ?? Number(r.seat_id);
      if (!Number.isFinite(seatNum) || seatNum <= 0) continue;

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
