import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({
  hasServiceRoleKey: false,
  supabase: { from: vi.fn() },
}));

import { parseTimeToMinutes, getShiftIntervals, doIntervalsOverlap } from "@/lib/shifts";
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
});
