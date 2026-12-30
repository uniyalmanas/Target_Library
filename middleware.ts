import { NextRequest, NextResponse } from "next/server";

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (images, icons, etc)
     * - api routes (direct access)
     */
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};

// Known platform domain hosts
const PLATFORM_DOMAINS = [
  "localhost",
  "127.0.0.1",
  "karopadhai.com",
  "libraryos.in",
  "targetlibrary.in",
  "vercel.app",
];

// Quick static mappings for edge performance
const KNOWN_SUBDOMAINS: Record<string, string> = {
  target: "target-library",
  demo: "demo-library",
  testing: "testing-library-1",
};

const KNOWN_CUSTOM_DOMAINS: Record<string, string> = {
  "thetargetlibrary.in": "target-library",
  "thetargetlibrary.com": "target-library",
  "demo.thetargetlibrary.in": "demo-library",
};

// Edge in-memory cache for dynamic custom domain / subdomain lookups
const dynamicDomainCache = new Map<string, { slug: string | null; expires: number }>();
const DOMAIN_CACHE_TTL_MS = 5 * 60 * 1000;
const NEGATIVE_CACHE_TTL_MS = 15 * 1000;

async function fetchTenantSlugOnce(
  supabaseUrl: string,
  supabaseKey: string,
  filter: string,
  timeoutMs: number
): Promise<{ ok: boolean; slug: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/libraries?select=slug&${filter}&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        signal: controller.signal,
      }
    );
    if (res.ok) {
      const rows = (await res.json()) as Array<{ slug?: string }>;
      return { ok: true, slug: rows?.[0]?.slug || null };
    }
    return { ok: false, slug: null };
  } catch {
    return { ok: false, slug: null };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveDynamicTenantSlug(
  host: string,
  candidateSub?: string,
  isPlatformSubdomain?: boolean
): Promise<string | null> {
  const cacheKey = candidateSub ? `${host}|${candidateSub}|${isPlatformSubdomain ? "p" : "c"}` : host;
  const now = Date.now();
  const cached = dynamicDomainCache.get(cacheKey);
  if (cached && now < cached.expires) {
    return cached.slug;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return null;
  }

  const safeHost = host.replace(/[^a-z0-9.-]/g, "");
  const safeSub = candidateSub ? candidateSub.replace(/[^a-z0-9-]/g, "") : "";
  const filter =
    isPlatformSubdomain && safeSub
      ? `or=(subdomain.eq.${safeSub},slug.eq.${safeSub})`
      : safeSub
      ? `or=(custom_domain.eq.${safeHost},subdomain.eq.${safeSub},slug.eq.${safeSub})`
      : `custom_domain=eq.${safeHost}`;

  // Try with a 4.5s timeout; if transient network/timeout error occurs, retry once instead of poisoning cache
  let result = await fetchTenantSlugOnce(supabaseUrl, supabaseKey, filter, 4500);
  if (!result.ok) {
    result = await fetchTenantSlugOnce(supabaseUrl, supabaseKey, filter, 4500);
  }

  if (result.ok) {
    const ttl = result.slug ? DOMAIN_CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS;
    dynamicDomainCache.set(cacheKey, { slug: result.slug, expires: now + ttl });
    return result.slug;
  }

  // On transient failure, return stale cached slug if we had one, and do NOT negative-cache
  return cached?.slug ?? null;
}

const PRIVATE_GLOBAL_PREFIXES = [
  "/superadmin",
  "/export-cache",
  "/import",
  "/auth",
  "/receipts",
  "/members",
  "/collections",
  "/due-fees",
  "/expenses",
  "/new-receipt",
  "/dashboard",
  "/desk",
];

const TENANT_DESK_RE = /^\/l\/[^/]+\/?$/;
const TENANT_PRIVATE_SUB_RE =
  /^\/l\/[^/]+\/(collections|dashboard|due-fees|expenses|join|logs|members|new-receipt|print|settings|student|website)(\/|$)/;

function isPrivatePath(pathname: string): boolean {
  if (
    PRIVATE_GLOBAL_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return true;
  }
  return TENANT_DESK_RE.test(pathname) || TENANT_PRIVATE_SUB_RE.test(pathname);
}

function withNoIndex(res: NextResponse): NextResponse {
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export async function middleware(req: NextRequest) {
  const url = req.nextUrl;
  const pathname = url.pathname;
  const host = (req.headers.get("host") || "").toLowerCase().split(":")[0].trim();

  // Pass through explicit tenant paths, superadmin, and SEO/PWA metadata files
  if (
    pathname.startsWith("/l/") ||
    pathname.startsWith("/superadmin") ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.webmanifest"
  ) {
    const res = NextResponse.next();
    return isPrivatePath(pathname) ? withNoIndex(res) : res;
  }

  let matchedSlug: string | null = null;
  let candidateSub: string | undefined;

  // 1. Check custom apex/branded domain match
  if (KNOWN_CUSTOM_DOMAINS[host]) {
    matchedSlug = KNOWN_CUSTOM_DOMAINS[host];
  }

  // 2. Check subdomain match (e.g. target.karopadhai.com, target.libraryos.in, target.localhost)
  if (!matchedSlug) {
    const parts = host.split(".");
    const hasSubdomain = host.endsWith(".localhost") ? parts.length >= 2 : parts.length >= 3;
    if (hasSubdomain) {
      const sub = parts[0];
      const reserved = ["www", "app", "api", "admin", "superadmin", "mail", "cdn", "assets"];
      if (!reserved.includes(sub)) {
        candidateSub = sub;
        if (KNOWN_SUBDOMAINS[sub]) {
          matchedSlug = KNOWN_SUBDOMAINS[sub];
        } else if (sub.endsWith("-library")) {
          matchedSlug = sub;
        }
      }
    }
  }

  // 3. Dynamic DB lookup for custom domains / subdomains not in static fast-path
  const isKnownPlatformRoot =
    PLATFORM_DOMAINS.some((d) => host === d || host === `www.${d}`) ||
    host.endsWith(".vercel.app");
  const isPlatformSubdomain =
    Boolean(candidateSub) &&
    PLATFORM_DOMAINS.some((d) => host.endsWith(`.${d}`));
  if (!matchedSlug && !isKnownPlatformRoot && host) {
    matchedSlug = await resolveDynamicTenantSlug(host, candidateSub, isPlatformSubdomain);
  }

  // 3. If a tenant domain was matched, rewrite internally
  if (matchedSlug) {
    // Root "/" on a library's subdomain/custom domain serves their Public Library Website
    if (pathname === "/") {
      return NextResponse.rewrite(new URL(`/l/${matchedSlug}/site`, req.url));
    }

    // "/desk" opens the library's Staff/Owner Desk
    if (pathname === "/desk") {
      return withNoIndex(NextResponse.rewrite(new URL(`/l/${matchedSlug}`, req.url)));
    }

    // If sub-features (e.g. /join, /print, /student, /settings, /site, /website)
    const tenantSubRoutes = ["/join", "/print", "/student", "/settings", "/site", "/website"];
    if (tenantSubRoutes.some((r) => pathname === r || pathname.startsWith(`${r}/`))) {
      const targetPath = `/l/${matchedSlug}${pathname}`;
      const res = NextResponse.rewrite(new URL(targetPath, req.url));
      return isPrivatePath(targetPath) ? withNoIndex(res) : res;
    }

    // For multi-tenant global pages (/members, /collections, /due-fees, /expenses, /new-receipt, /dashboard)
    const globalPages = ["/members", "/collections", "/due-fees", "/expenses", "/new-receipt", "/dashboard"];
    if (globalPages.some((p) => pathname.startsWith(p))) {
      const targetPath = `/l/${matchedSlug}${pathname}`;
      return withNoIndex(NextResponse.rewrite(new URL(`${targetPath}${url.search}`, req.url)));
    }
  }

  const res = NextResponse.next();
  return isPrivatePath(pathname) ? withNoIndex(res) : res;
}
