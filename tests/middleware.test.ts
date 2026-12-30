import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

describe("middleware domain routing", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SECRET_KEY: "test-key",
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  function makeReq(url: string, host: string) {
    return new NextRequest(url, { headers: { host } });
  }

  it("serves main platform site for www.karopadhai.com without DB lookup", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { middleware } = await import("@/middleware");
    const res = await middleware(makeReq("https://www.karopadhai.com/", "www.karopadhai.com"));

    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("serves main platform site for apex karopadhai.com without DB lookup", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { middleware } = await import("@/middleware");
    const res = await middleware(makeReq("https://karopadhai.com/", "karopadhai.com"));

    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("serves main platform site for *.vercel.app without DB lookup", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { middleware } = await import("@/middleware");
    const res = await middleware(
      makeReq("https://library-ms-three.vercel.app/", "library-ms-three.vercel.app")
    );

    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rewrites tenant subdomains on karopadhai.com to the tenant site", async () => {
    const { middleware } = await import("@/middleware");
    const res = await middleware(
      makeReq("https://target.karopadhai.com/", "target.karopadhai.com")
    );

    expect(res.headers.get("x-middleware-rewrite")).toBe(
      "https://target.karopadhai.com/l/target-library/site"
    );
  });

  it("does not rewrite /sitemap.xml or /robots.txt on tenant subdomains", async () => {
    const { middleware } = await import("@/middleware");
    const sitemapRes = await middleware(
      makeReq("https://target.karopadhai.com/sitemap.xml", "target.karopadhai.com")
    );
    const robotsRes = await middleware(
      makeReq("https://target.karopadhai.com/robots.txt", "target.karopadhai.com")
    );

    expect(sitemapRes.headers.get("x-middleware-rewrite")).toBeNull();
    expect(robotsRes.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("uses valid PostgREST custom_domain=eq syntax and fails open on unknown domains", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify([]), { status: 200 }));
    const { middleware } = await import("@/middleware");
    const res = await middleware(
      makeReq("https://unknown-domain.example/", "unknown-domain.example")
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchSpy.mock.calls[0][0]);
    expect(calledUrl).toContain("custom_domain=eq.unknown-domain.example");
    expect(calledUrl).not.toContain("custom_domain.eq.");
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("resolves dynamic karopadhai.com subdomains via subdomain/slug without custom_domain", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify([{ slug: "students-library" }]), { status: 200 })
      );
    const { middleware } = await import("@/middleware");
    const res = await middleware(
      makeReq("https://students.karopadhai.com/", "students.karopadhai.com")
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchSpy.mock.calls[0][0]);
    expect(calledUrl).toContain("or=(subdomain.eq.students,slug.eq.students)");
    expect(calledUrl).not.toContain("custom_domain");
    expect(res.headers.get("x-middleware-rewrite")).toBe(
      "https://students.karopadhai.com/l/students-library/site"
    );
  });

  it("sets X-Robots-Tag noindex, nofollow on private platform, tenant, and subdomain routes", async () => {
    const { middleware } = await import("@/middleware");
    const privateCases: Array<[string, string]> = [
      ["https://www.karopadhai.com/superadmin", "www.karopadhai.com"],
      ["https://www.karopadhai.com/l/target-library", "www.karopadhai.com"],
      ["https://www.karopadhai.com/l/target-library/settings", "www.karopadhai.com"],
      ["https://www.karopadhai.com/l/target-library/print", "www.karopadhai.com"],
      ["https://www.karopadhai.com/l/target-library/members", "www.karopadhai.com"],
      ["https://www.karopadhai.com/members", "www.karopadhai.com"],
      ["https://www.karopadhai.com/receipts/abc123", "www.karopadhai.com"],
      ["https://target.karopadhai.com/desk", "target.karopadhai.com"],
      ["https://target.karopadhai.com/settings", "target.karopadhai.com"],
      ["https://target.karopadhai.com/members", "target.karopadhai.com"],
    ];

    for (const [url, host] of privateCases) {
      const res = await middleware(makeReq(url, host));
      expect(res.headers.get("X-Robots-Tag"), url).toBe("noindex, nofollow");
    }
  });

  it("does not set X-Robots-Tag noindex on public platform or library site routes", async () => {
    const { middleware } = await import("@/middleware");
    const publicCases: Array<[string, string]> = [
      ["https://www.karopadhai.com/", "www.karopadhai.com"],
      ["https://www.karopadhai.com/libraries/dehradun", "www.karopadhai.com"],
      ["https://www.karopadhai.com/l/target-library/site", "www.karopadhai.com"],
      ["https://target.karopadhai.com/", "target.karopadhai.com"],
      ["https://target.karopadhai.com/site", "target.karopadhai.com"],
    ];

    for (const [url, host] of publicCases) {
      const res = await middleware(makeReq(url, host));
      expect(res.headers.get("X-Robots-Tag"), url).toBeNull();
    }
  });

  it("rewrites subdomain workspace routes (/members, /dashboard, /collections) directly to /l/<slug>/...", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify([{ slug: "sarswati-library" }]), { status: 200 })
    );
    const { middleware } = await import("@/middleware");
    const res = await middleware(
      makeReq("https://sarswati.karopadhai.com/members?filter=active", "sarswati.karopadhai.com")
    );

    expect(res.headers.get("x-middleware-rewrite")).toBe(
      "https://sarswati.karopadhai.com/l/sarswati-library/members?filter=active"
    );
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });
});
