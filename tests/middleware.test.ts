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
});
