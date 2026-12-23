import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { createSessionToken } from "@/lib/serverAuth";

const mockGetUser = vi.fn();
const mockSingle = vi.fn();
const mockMaybeSingle = vi.fn();
const mockUpdateEq = vi.fn(async () => ({ error: null }));

vi.mock("@/lib/supabase", () => {
  const mockChain: Record<string, unknown> = {
    select: vi.fn(() => mockChain),
    eq: vi.fn(() => mockChain),
    ilike: vi.fn(() => mockChain),
    limit: vi.fn(() => mockChain),
    update: vi.fn(() => ({ eq: mockUpdateEq })),
    insert: vi.fn(async () => ({ error: null })),
    single: mockSingle,
    maybeSingle: mockMaybeSingle,
    then: undefined,
  };

  return {
    hasServiceRoleKey: true,
    supabase: {
      auth: {
        getUser: mockGetUser,
      },
      from: vi.fn(() => mockChain),
    },
  };
});

describe("Google OAuth, Session, Password & Health APIs", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = "test-session-secret-key-at-least-16-chars";
    process.env.SUPERADMIN_EMAIL = "uniyalmanas@gmail.com";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows SuperAdmin Gmail to log directly into any target library", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: {
        user: {
          email: "uniyalmanas@gmail.com",
          user_metadata: { full_name: "Manas Uniyal" },
        },
      },
      error: null,
    });
    mockMaybeSingle.mockResolvedValueOnce({
      data: { id: "lib-99" },
      error: null,
    });

    const { POST } = await import("@/app/api/auth/google-session/route");
    const res = await POST(
      new Request("http://localhost/api/auth/google-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          access_token: "valid-google-token",
          target_slug: "apex-library",
        }),
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.user.role).toBe("superadmin");
    expect(json.user.isMaster).toBe(true);
    expect(json.user.slug).toBe("apex-library");
    expect(json.user.libraryId).toBe("lib-99");
  });

  it("allows registered library owner to log in via linked Gmail", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: {
        user: {
          email: "owner@apex.com",
          user_metadata: { full_name: "Apex Owner" },
        },
      },
      error: null,
    });
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        id: "lib-1",
        slug: "apex-library",
        name: "Apex Library",
        owner_email: "owner@apex.com",
      },
      error: null,
    });

    const { POST } = await import("@/app/api/auth/google-session/route");
    const res = await POST(
      new Request("http://localhost/api/auth/google-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          access_token: "valid-owner-token",
          target_slug: "apex-library",
        }),
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.user.role).toBe("owner");
    expect(json.user.slug).toBe("apex-library");
  });

  it("rejects unlinked Gmail accounts with 403", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: {
        user: {
          email: "stranger@gmail.com",
          user_metadata: { full_name: "Stranger" },
        },
      },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });

    const { POST } = await import("@/app/api/auth/google-session/route");
    const res = await POST(
      new Request("http://localhost/api/auth/google-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_token: "stranger-token" }),
      })
    );

    expect(res.status).toBe(403);
  });

  it("returns 401 for unauthenticated GET /api/auth/session and 200 for valid token", async () => {
    const { GET } = await import("@/app/api/auth/session/route");

    const unauthRes = await GET(new Request("http://localhost/api/auth/session"));
    expect(unauthRes.status).toBe(401);

    const token = createSessionToken({
      role: "owner",
      slug: "apex-library",
      libraryId: "lib-1",
      username: "owner",
    });
    const authRes = await GET(
      new Request("http://localhost/api/auth/session", {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(authRes.status).toBe(200);
    const json = await authRes.json();
    expect(json.authenticated).toBe(true);
    expect(json.user.role).toBe("owner");
    expect(json.user.slug).toBe("apex-library");
  });

  it("enforces owner role and 6-char minimum on PUT /api/libraries/[slug]/staff-password", async () => {
    const { PUT } = await import("@/app/api/libraries/[slug]/staff-password/route");

    const staffToken = createSessionToken({ role: "staff", slug: "apex-library" });
    const staffRes = await PUT(
      new Request("http://localhost/api/libraries/apex-library/staff-password", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${staffToken}`,
        },
        body: JSON.stringify({ target_role: "owner", new_password: "newpass123" }),
      }),
      { params: Promise.resolve({ slug: "apex-library" }) }
    );
    expect(staffRes.status).toBe(403);

    mockSingle.mockResolvedValueOnce({
      data: { id: "lib-1", slug: "apex-library", name: "Apex Library" },
      error: null,
    });
    const ownerToken = createSessionToken({ role: "owner", slug: "apex-library" });
    const shortRes = await PUT(
      new Request("http://localhost/api/libraries/apex-library/staff-password", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ target_role: "owner", new_password: "123" }),
      }),
      { params: Promise.resolve({ slug: "apex-library" }) }
    );
    expect(shortRes.status).toBe(400);

    mockSingle.mockResolvedValueOnce({
      data: { id: "lib-1", slug: "apex-library", name: "Apex Library" },
      error: null,
    });
    mockMaybeSingle.mockResolvedValueOnce({ data: { id: "user-1" }, error: null });

    const okRes = await PUT(
      new Request("http://localhost/api/libraries/apex-library/staff-password", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ target_role: "owner", new_password: "OwnerSecret2026" }),
      }),
      { params: Promise.resolve({ slug: "apex-library" }) }
    );
    expect(okRes.status).toBe(200);
  });

  it("reports healthy status from GET /api/health", async () => {
    const { GET } = await import("@/app/api/health/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.config.sessionSecret).toBe(true);
    expect(json.config.superAdminEmail).toBe(true);
  });
});
