import { describe, it, expect, vi, beforeAll } from "vitest";
import { createSessionToken } from "@/lib/serverAuth";

vi.mock("@/lib/supabase", () => {
  const mockChain: Record<string, unknown> = {
    select: vi.fn(() => mockChain),
    eq: vi.fn(() => mockChain),
    neq: vi.fn(() => mockChain),
    not: vi.fn(() => mockChain),
    gte: vi.fn(() => mockChain),
    or: vi.fn(() => mockChain),
    order: vi.fn(() => mockChain),
    limit: vi.fn(() => mockChain),
    single: vi.fn(async () => ({
      data: {
        id: "lib-1",
        slug: "alpha-library",
        name: "Alpha Library",
        city: "Dehradun",
        phone: "9876543210",
        address: "123 Main St",
        logo_url: null,
        upi_id: "alpha@upi",
        upi_name: "Alpha Library",
        monthly_fee: 600,
        discount_code: "SECRET_VIP_50",
        is_lifetime_fixed: true,
        subscription_status: "active",
        trial_ends_at: null,
        subscription_ends_at: null,
        owner_email: "secret-owner@example.com",
        receipt_no: 42,
        student_id: 101,
        library_id: "lib-1",
        amount_paid: 900,
        start_date: "2026-12-01",
        end_date: "2027-01-01",
        members: {
          student_id: 101,
          name: "Test Student",
          phone: "9876543210",
          aadhar_no: "123456789012",
        },
        seats: { seat_number: 5 },
      },
      error: null,
    })),
    maybeSingle: vi.fn(async () => ({
      data: {
        name: "Alpha Library",
        city: "Dehradun",
        slug: "alpha-library",
        logo_url: null,
        upi_id: "alpha@upi",
        upi_name: "Alpha Library",
        shifts_config: [],
      },
      error: null,
    })),
  };

  return {
    hasServiceRoleKey: true,
    supabase: {
      from: vi.fn(() => mockChain),
    },
  };
});

describe("Launch readiness security & billing guards", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = "test-session-secret-key-at-least-16-chars";
  });

  it("masks phone and strips aadhar_no on unauthenticated GET /api/receipts/[id]", async () => {
    const { GET } = await import("@/app/api/receipts/[id]/route");
    const res = await GET(new Request("http://localhost/api/receipts/42"), {
      params: Promise.resolve({ id: "42" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.receipt?.members?.aadhar_no).toBeNull();
    expect(json.receipt?.members?.phone).toBe("••••••3210");
  });

  it("strips owner_email and billing secrets on unauthenticated GET /api/libraries/[slug]/settings", async () => {
    const { GET } = await import("@/app/api/libraries/[slug]/settings/route");
    const res = await GET(new Request("http://localhost/api/libraries/alpha-library/settings"), {
      params: Promise.resolve({ slug: "alpha-library" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.library?.name).toBe("Alpha Library");
    expect(json.library?.owner_email).toBeUndefined();
    expect(json.library?.discount_code).toBeUndefined();
    expect(json.library?.is_lifetime_fixed).toBeUndefined();
    expect(json.library?.monthly_fee).toBeUndefined();
  });

  it("returns full settings for authenticated staff on GET /api/libraries/[slug]/settings", async () => {
    const { GET } = await import("@/app/api/libraries/[slug]/settings/route");
    const token = createSessionToken({ role: "owner", slug: "alpha-library", libraryId: "lib-1" });
    const res = await GET(
      new Request("http://localhost/api/libraries/alpha-library/settings", {
        headers: { Authorization: `Bearer ${token}` },
      }),
      { params: Promise.resolve({ slug: "alpha-library" }) }
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.library?.owner_email).toBe("secret-owner@example.com");
  });

  it("rejects invalid phone on GET /api/libraries/[slug]/student", async () => {
    const { GET } = await import("@/app/api/libraries/[slug]/student/route");
    const res = await GET(new Request("http://localhost/api/libraries/alpha-library/student?phone=123"), {
      params: Promise.resolve({ slug: "alpha-library" }),
    });
    expect(res.status).toBe(400);
  });

  it("blocks unauthenticated POST /api/receipts with 401", async () => {
    const { POST } = await import("@/app/api/receipts/route");
    const res = await POST(
      new Request("http://localhost/api/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "alpha-library",
          name: "Student",
          seat_id: 1,
          subscription_type: "full_day",
          amount_paid: 900,
          start_date: "2026-12-01",
        }),
      })
    );
    expect(res.status).toBe(401);
  });

  it("blocks cross-tenant POST /api/receipts with 403", async () => {
    const { POST } = await import("@/app/api/receipts/route");
    const token = createSessionToken({ role: "staff", slug: "alpha-library", libraryId: "lib-1" });
    const res = await POST(
      new Request("http://localhost/api/receipts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          slug: "beta-library",
          name: "Student",
          seat_id: 1,
          subscription_type: "full_day",
          amount_paid: 900,
          start_date: "2026-12-01",
        }),
      })
    );
    expect(res.status).toBe(403);
  });

  it("rejects POST /api/admission-requests with missing required fields", async () => {
    const { POST } = await import("@/app/api/admission-requests/route");
    const res = await POST(
      new Request("http://localhost/api/admission-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "alpha-library" }),
      })
    );
    expect(res.status).toBe(400);
  });
});
