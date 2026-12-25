import { describe, it, expect, vi, beforeAll } from "vitest";
import { createSessionToken } from "@/lib/serverAuth";
import { getClientIp } from "@/lib/rateLimit";

vi.mock("@/lib/supabase", () => {
  const mockChain: Record<string, unknown> = {
    select: vi.fn(() => mockChain),
    eq: vi.fn(() => mockChain),
    neq: vi.fn(() => mockChain),
    not: vi.fn(() => mockChain),
    gte: vi.fn(() => mockChain),
    order: vi.fn(() => mockChain),
    limit: vi.fn(() => mockChain),
    single: vi.fn(async () => ({
      data: {
        id: "lib-1",
        slug: "alpha-library",
        name: "Alpha Library",
        city: "Dehradun",
        logo_url: null,
        subscription_status: "active",
        trial_ends_at: null,
        subscription_ends_at: null,
        owner_email: "secret-owner@example.com",
        phone: "9999999999",
        upi_id: "secret@upi",
      },
      error: null,
    })),
    maybeSingle: vi.fn(async () => ({ data: null, error: null })),
  };

  return {
    hasServiceRoleKey: true,
    supabase: {
      from: vi.fn(() => mockChain),
    },
  };
});

describe("API security & tenant isolation", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = "test-session-secret-key-at-least-16-chars";
  });

  it("blocks unauthenticated GET /api/seats for non-demo tenants", async () => {
    const { GET } = await import("@/app/api/seats/route");
    const res = await GET(new Request("http://localhost/api/seats?slug=alpha-library"));
    expect(res.status).toBe(401);
  });

  it("allows GET /api/seats for demo-library without login", async () => {
    const { GET } = await import("@/app/api/seats/route");
    const res = await GET(new Request("http://localhost/api/seats?slug=demo-library"));
    expect(res.status).toBe(200);
  });

  it("blocks unauthenticated GET /api/receipts even when student_id is provided", async () => {
    const { GET } = await import("@/app/api/receipts/route");
    const res = await GET(new Request("http://localhost/api/receipts?student_id=101&slug=alpha-library"));
    expect(res.status).toBe(401);
  });

  it("blocks unauthenticated GET /api/subscription-requests?slug=...", async () => {
    const { GET } = await import("@/app/api/subscription-requests/route");
    const res = await GET(new Request("http://localhost/api/subscription-requests?slug=alpha-library"));
    expect(res.status).toBe(401);
  });

  it("strips sensitive fields from unauthenticated GET /api/libraries", async () => {
    const { GET } = await import("@/app/api/libraries/route");
    const res = await GET(new Request("http://localhost/api/libraries"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.library).toBeDefined();
    expect(json.library.owner_email).toBeUndefined();
    expect(json.library.phone).toBeUndefined();
    expect(json.library.upi_id).toBeUndefined();
    expect(json.library.slug).toBe("target-library");
  });

  it("rejects POST /api/libraries without explicit passwords", async () => {
    const { POST } = await import("@/app/api/libraries/route");
    const res = await POST(
      new Request("http://localhost/api/libraries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Lib", slug: "test-lib" }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("blocks cross-tenant GET /api/receipts with 403", async () => {
    const { GET } = await import("@/app/api/receipts/route");
    const token = createSessionToken({ role: "staff", slug: "alpha-library" });
    const res = await GET(
      new Request("http://localhost/api/receipts?student_id=101&slug=beta-library", {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(res.status).toBe(403);
  });

  it("blocks tenantless GET /api/receipts for a staff session with no library context", async () => {
    const { GET } = await import("@/app/api/receipts/route");
    const token = createSessionToken({ role: "staff" });
    const res = await GET(
      new Request("http://localhost/api/receipts", {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toMatch(/tenant context/i);
  });

  it("prefers trusted proxy IP headers over spoofable x-forwarded-for", () => {
    const req = new Request("http://localhost/api/auth/login", {
      headers: {
        "x-forwarded-for": "9.9.9.9",
        "x-real-ip": "1.2.3.4",
        "x-vercel-forwarded-for": "5.6.7.8",
      },
    });
    expect(getClientIp(req)).toBe("5.6.7.8");

    const realIpReq = new Request("http://localhost/api/auth/login", {
      headers: {
        "x-forwarded-for": "9.9.9.9",
        "x-real-ip": "1.2.3.4",
      },
    });
    expect(getClientIp(realIpReq)).toBe("1.2.3.4");
  });
});
