import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/supabase", () => ({
  hasServiceRoleKey: false,
  supabase: { from: vi.fn() },
}));

import { findSeatConflictReceipt } from "@/lib/shifts";
import { computeEndDate, computeCalendarMonthEnd } from "@/lib/dates";
import { resolvePremiumSeatForNumber } from "@/lib/premiumSeats";
import {
  formatSeatForWhatsApp,
  generateDueFeeWhatsAppMessage,
  generateUpiIntentUrl,
} from "@/lib/upi";
import { middleware } from "@/middleware";

describe("Comprehensive Library Workflow Regressions", () => {
  describe("Seat Conflict, Vacate & Renewal Date Logic", () => {
    it("allows renewal starting the day after current end_date without self-conflict", () => {
      const currentEndDate = "2027-01-15";
      const renewalStart = computeEndDate(currentEndDate, 1); // 2027-01-16
      const renewalEnd = computeCalendarMonthEnd(renewalStart, 1);

      const existing = [
        {
          receipt_no: 201,
          student_id: 12,
          start_date: "2026-12-15",
          end_date: currentEndDate,
          subscription_type: "full_day",
          shift_type: null,
          is_vacated: false,
          members: { name: "Rohan" },
        },
      ];

      expect(
        findSeatConflictReceipt(existing, renewalStart, renewalEnd, "full_day", null)
      ).toBeNull();
    });

    it("blocks overlapping dates when renewal mistakenly starts on or before current end_date", () => {
      const existing = [
        {
          receipt_no: 201,
          student_id: 12,
          start_date: "2026-12-15",
          end_date: "2027-01-15",
          subscription_type: "full_day",
          shift_type: null,
          is_vacated: false,
          members: { name: "Rohan" },
        },
      ];

      const conflict = findSeatConflictReceipt(
        existing,
        "2027-01-15",
        "2027-02-15",
        "full_day",
        null
      );
      expect(conflict?.receipt_no).toBe(201);
    });

    it("never blocks a green seat when student's latest receipt is vacated or cancelled", () => {
      const existing = [
        {
          receipt_no: 90,
          student_id: 55,
          start_date: "2026-12-01",
          end_date: "2027-02-01",
          subscription_type: "full_day",
          shift_type: null,
          is_vacated: false,
          members: { name: "Isha Arya" },
        },
        {
          receipt_no: 110,
          student_id: 55,
          start_date: "2026-12-10",
          end_date: "2027-01-10",
          subscription_type: "full_day",
          shift_type: null,
          is_vacated: true,
          members: { name: "Isha Arya" },
        },
      ];

      expect(
        findSeatConflictReceipt(existing, "2027-01-02", "2027-02-02", "full_day", null)
      ).toBeNull();
    });

    it("allows non-overlapping half-day shifts on the same seat and blocks clashing ones", () => {
      const shifts = [
        { id: "morning", name: "Morning", start_time: "06:00", end_time: "14:00", base_price: 600, sheet_price: 900 },
        { id: "evening", name: "Evening", start_time: "14:00", end_time: "22:00", base_price: 600, sheet_price: 900 },
      ];
      const existing = [
        {
          receipt_no: 301,
          student_id: 88,
          start_date: "2027-01-01",
          end_date: "2027-02-01",
          subscription_type: "half_day",
          shift_type: "morning",
          is_vacated: false,
          members: { name: "Amit" },
        },
      ];

      expect(
        findSeatConflictReceipt(existing, "2027-01-01", "2027-02-01", "half_day", "evening", shifts)
      ).toBeNull();

      expect(
        findSeatConflictReceipt(existing, "2027-01-01", "2027-02-01", "half_day", "morning", shifts)?.receipt_no
      ).toBe(301);
    });

    it("excludes the receipt being edited via excludeReceiptNo", () => {
      const existing = [
        {
          receipt_no: 400,
          student_id: 19,
          start_date: "2027-01-01",
          end_date: "2027-02-01",
          subscription_type: "full_day",
          shift_type: null,
          is_vacated: false,
        },
      ];
      expect(
        findSeatConflictReceipt(existing, "2027-01-01", "2027-02-01", "full_day", null, undefined, 400)
      ).toBeNull();
    });
  });

  describe("Premium Seat Resolution, UPI QR & WhatsApp Formatting", () => {
    it("resolves single-seat, range, and full-hall premium tiers cleanly", () => {
      const sections = [
        { id: "h1", name: "Hall A", from_seat: 1, to_seat: 40, restart_numbering: true },
        { id: "h2", name: "VIP Hall", from_seat: 41, to_seat: 60, restart_numbering: true },
      ];
      const websiteConfig = {
        show_premium_seats: true,
        premium_seats: [
          { id: "t1", name: "Corner Desk", seat_range: "Hall A (5)", price: 1400 },
          { id: "t2", name: "VIP Lounge", seat_range: "VIP Hall", price: 2000 },
        ],
      };

      expect(resolvePremiumSeatForNumber(5, websiteConfig, sections)?.price).toBe(1400);
      expect(resolvePremiumSeatForNumber(50, websiteConfig, sections)?.price).toBe(2000);
      expect(resolvePremiumSeatForNumber(10, websiteConfig, sections)).toBeNull();
      expect(resolvePremiumSeatForNumber(9999, websiteConfig, sections)).toBeNull();
      expect(
        resolvePremiumSeatForNumber(5, { ...websiteConfig, show_premium_seats: false }, sections)
      ).toBeNull();
    });

    it("embeds premium price in UPI intent URL and WhatsApp reminder for 1-N halls", () => {
      const sections = [
        { id: "h1", name: "Hall 1", from_seat: 1, to_seat: 50, restart_numbering: true },
        { id: "h2", name: "Hall 2", from_seat: 51, to_seat: 100, restart_numbering: true },
      ];
      const seatLabel = formatSeatForWhatsApp(64, sections, "full_day");
      expect(seatLabel).toBe("Hall 2 • Seat #14");

      const upi = generateUpiIntentUrl({
        upiId: "targetlibrary@upi",
        payeeName: "The Target Library",
        amount: 1800,
        note: `Renewal ${seatLabel}`,
      });
      expect(upi).toContain("am=1800.00");

      const waMsg = generateDueFeeWhatsAppMessage({
        studentName: "Priya",
        seatNumber: seatLabel,
        shiftName: "Full Day",
        amountDue: 1800,
        libraryName: "The Target Library",
        upiId: "targetlibrary@upi",
        premiumTierName: "VIP Cabin",
      });
      expect(waMsg).toContain("₹1800");
      expect(waMsg).toContain("Hall 2 • Seat #14");
      expect(waMsg).toContain("⭐ VIP Cabin");
    });
  });

  describe("Multi-Tenant Middleware Routing", () => {
    it("passes explicit /l/saraswati-library/site through even on target.karopadhai.com", async () => {
      const req = new NextRequest("https://target.karopadhai.com/l/saraswati-library/site", {
        headers: { host: "target.karopadhai.com" },
      });
      const res = await middleware(req);
      expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    });

    it("rewrites /join on target.karopadhai.com to /l/target-library/join", async () => {
      const req = new NextRequest("https://target.karopadhai.com/join", {
        headers: { host: "target.karopadhai.com" },
      });
      const res = await middleware(req);
      expect(res.headers.get("x-middleware-rewrite")).toContain("/l/target-library/join");
    });
  });
});
