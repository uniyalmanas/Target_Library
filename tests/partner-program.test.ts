import { describe, it, expect, vi, beforeAll } from "vitest";
import {
  calculateCommissionAmount,
  computeCommissionEndDate,
  getPartnerTier,
  isSelfReferral,
  isWithinCommissionWindow,
} from "@/lib/partnerProgram";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(),
  },
}));

describe("Karo Padhai Partner Programme", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = "test-session-secret-key-at-least-16-chars";
  });

  it("calculates Standard Partner commissions (<25 active referrals)", () => {
    expect(getPartnerTier(0)).toBe("standard");
    expect(getPartnerTier(24)).toBe("standard");
    expect(calculateCommissionAmount(299, "standard")).toBe(75);
    expect(calculateCommissionAmount(599, "standard")).toBe(150);
  });

  it("unlocks Growth Partner commissions at 25+ active referrals for all plans", () => {
    expect(getPartnerTier(25)).toBe("growth");
    expect(getPartnerTier(40)).toBe("growth");
    expect(calculateCommissionAmount(299, "growth")).toBe(100);
    expect(calculateCommissionAmount(599, "growth")).toBe(200);
  });

  it("enforces the 24-month commission duration window per referred customer", () => {
    const firstPaid = new Date("2026-01-01T00:00:00.000Z");
    const endsAt = computeCommissionEndDate(firstPaid);
    expect(isWithinCommissionWindow(firstPaid, endsAt, new Date("2027-06-01T00:00:00.000Z"))).toBe(true);
    expect(isWithinCommissionWindow(firstPaid, endsAt, new Date("2028-01-02T00:00:00.000Z"))).toBe(false);
  });

  it("blocks self-referrals by matching phone or email", () => {
    expect(
      isSelfReferral({
        partnerPhone: "+91 9876543210",
        ownerPhone: "9876543210",
      })
    ).toBe(true);
    expect(
      isSelfReferral({
        partnerEmail: "Partner@Example.com",
        ownerEmail: "partner@example.com",
      })
    ).toBe(true);
    expect(
      isSelfReferral({
        partnerPhone: "9876543210",
        partnerEmail: "a@example.com",
        ownerPhone: "9999999999",
        ownerEmail: "b@example.com",
      })
    ).toBe(false);
  });

  it("blocks unauthenticated SuperAdmin requests to /api/partners", async () => {
    const { GET, PATCH } = await import("@/app/api/partners/route");
    const getRes = await GET(new Request("http://localhost/api/partners"));
    expect(getRes.status).toBe(401);

    const patchRes = await PATCH(
      new Request("http://localhost/api/partners", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_partner_status", partner_id: "1", status: "suspended" }),
      })
    );
    expect(patchRes.status).toBe(401);
  });
});
