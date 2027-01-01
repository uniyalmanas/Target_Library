import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({
  hasServiceRoleKey: false,
  supabase: { from: vi.fn() },
}));

import { parseTimeToMinutes, getShiftIntervals, doIntervalsOverlap, findSeatConflictReceipt } from "@/lib/shifts";
import { resolvePremiumSeatForNumber } from "@/lib/premiumSeats";
import { addDaysToDate, parseDateParts } from "@/lib/dates";

describe("shifts & dates domain logic", () => {
  it("treats touching shift boundaries as non-overlapping", () => {
    const morning = { start: parseTimeToMinutes("06:00"), end: parseTimeToMinutes("14:00", true) };
    const evening = { start: parseTimeToMinutes("14:00"), end: parseTimeToMinutes("00:00", true) };
    expect(doIntervalsOverlap(morning, evening)).toBe(false);
  });

  it("detects overlapping shifts including overnight shifts", () => {
    const night = getShiftIntervals({
      id: "night",
      name: "Night",
      start_time: "22:00",
      end_time: "06:00",
      base_price: 500,
      sheet_price: 800,
    });
    expect(night).toHaveLength(2);
    const earlyMorning = { start: parseTimeToMinutes("05:00"), end: parseTimeToMinutes("10:00", true) };
    expect(night.some((interval) => doIntervalsOverlap(interval, earlyMorning))).toBe(true);
  });

  it("adds days safely across month boundaries", () => {
    expect(addDaysToDate("2026-10-30", 1)).toBe("2026-10-31");
    expect(addDaysToDate("2026-10-31", 1)).toBe("2026-11-01");
    expect(parseDateParts("invalid")).toBeNull();
  });

  it("ignores older unvacated receipts when a student's latest receipt on the seat is vacated", () => {
    const receipts = [
      {
        receipt_no: 100,
        student_id: 42,
        start_date: "2026-12-01",
        end_date: "2027-01-31",
        subscription_type: "full_day",
        shift_type: null,
        is_vacated: false,
        members: { name: "Sachin" },
      },
      {
        receipt_no: 120,
        student_id: 42,
        start_date: "2026-12-15",
        end_date: "2027-01-15",
        subscription_type: "full_day",
        shift_type: null,
        is_vacated: true,
        members: { name: "Sachin" },
      },
    ];

    const conflict = findSeatConflictReceipt(
      receipts,
      "2027-01-01",
      "2027-02-01",
      "full_day",
      null
    );
    expect(conflict).toBeNull();
  });

  it("still blocks when an active non-vacated student occupies an overlapping slot", () => {
    const receipts = [
      {
        receipt_no: 125,
        student_id: 77,
        start_date: "2026-12-20",
        end_date: "2027-01-20",
        subscription_type: "full_day",
        shift_type: null,
        is_vacated: false,
        members: { name: "Isha Arya" },
      },
    ];

    const conflict = findSeatConflictReceipt(
      receipts,
      "2027-01-01",
      "2027-02-01",
      "full_day",
      null
    );
    expect(conflict?.receipt_no).toBe(125);
  });

  it("matches premium seat tiers for both normal and 1-N per-hall libraries", () => {
    const websiteConfig = {
      show_premium_seats: true,
      premium_seats: [
        { id: "p1", name: "VIP Cabin", seat_range: "Seats 1-20", price: 1800 },
        { id: "p2", name: "AC Hall B", seat_range: "Hall B (1-10)", price: 1500 },
      ],
    };
    const sections = [
      { id: "h1", name: "Hall A", from_seat: 1, to_seat: 50, restart_numbering: true },
      { id: "h2", name: "Hall B", from_seat: 51, to_seat: 100, restart_numbering: true },
    ];

    expect(resolvePremiumSeatForNumber(10, websiteConfig, sections)?.price).toBe(1800);
    expect(resolvePremiumSeatForNumber(55, websiteConfig, sections)?.price).toBe(1500);
    expect(resolvePremiumSeatForNumber(75, websiteConfig, sections)).toBeNull();
  });
});
