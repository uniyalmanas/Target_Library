import { describe, it, expect, beforeAll } from "vitest";
import {
  createSessionToken,
  verifySessionToken,
  requireStaff,
  requireOwner,
  requireSuperAdmin,
  safeCompare,
} from "@/lib/serverAuth";

describe("serverAuth", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = "test-session-secret-key-at-least-16-chars";
    process.env.OWNER_PASSWORD = "LegacyOwnerPass";
    process.env.FOUNDER_MASTER_PASSWORD = "FounderMasterPass";
  });

  it("signs and verifies valid session tokens", () => {
    const token = createSessionToken({
      role: "owner",
      slug: "alpha-library",
      libraryId: "lib-1",
      username: "owner",
    });
    const payload = verifySessionToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.role).toBe("owner");
    expect(payload?.slug).toBe("alpha-library");
  });

  it("rejects tampered and expired tokens", () => {
    const token = createSessionToken({ role: "staff", slug: "alpha-library" });
    const [data, sig] = token.split(".");
    const tampered = `${data}.${sig.slice(0, -1)}X`;
    expect(verifySessionToken(tampered)).toBeNull();

    const expired = createSessionToken({ role: "staff", slug: "alpha-library" }, -1000);
    expect(verifySessionToken(expired)).toBeNull();
  });

  it("rejects legacy x-owner-auth header fallback", () => {
    const req = new Request("http://localhost/api/seats?slug=target-library", {
      headers: { "x-owner-auth": "LegacyOwnerPass" },
    });
    expect(requireStaff(req, "target-library").authorized).toBe(false);
    expect(requireOwner(req, "target-library").authorized).toBe(false);

    const superReq = new Request("http://localhost/api/libraries", {
      headers: { "x-owner-auth": "FounderMasterPass" },
    });
    expect(requireSuperAdmin(superReq).authorized).toBe(false);
  });

  it("enforces strict tenant slug matching for staff and owner", () => {
    const token = createSessionToken({ role: "owner", slug: "alpha-library" });
    const sameTenantReq = new Request("http://localhost/api/members", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(requireStaff(sameTenantReq, "alpha-library").authorized).toBe(true);
    expect(requireOwner(sameTenantReq, "alpha-library").authorized).toBe(true);

    const otherTenantRes = requireStaff(sameTenantReq, "beta-library");
    expect(otherTenantRes.authorized).toBe(false);
    expect(otherTenantRes.status).toBe(403);
  });

  it("allows superadmin across tenants", () => {
    const token = createSessionToken({ role: "superadmin", isMaster: true });
    const req = new Request("http://localhost/api/members", {
      headers: { Cookie: `library_session=${token}` },
    });
    expect(requireStaff(req, "any-library").authorized).toBe(true);
    expect(requireSuperAdmin(req).authorized).toBe(true);
  });

  it("performs constant-time string comparison", () => {
    expect(safeCompare("abc123", "abc123")).toBe(true);
    expect(safeCompare("abc123", "abc124")).toBe(false);
    expect(safeCompare("abc", "abcd")).toBe(false);
    expect(safeCompare(null, "abc")).toBe(false);
  });
});
