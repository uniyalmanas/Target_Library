"use client";

import { getStoredSession } from "./auth";

const PLATFORM_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "karopadhai.com",
  "www.karopadhai.com",
  "libraryos.in",
  "www.libraryos.in",
  "targetlibrary.in",
  "www.targetlibrary.in",
]);

const KNOWN_SUBDOMAIN_SLUGS: Record<string, string> = {
  target: "target-library",
  demo: "demo-library",
  testing: "testing-library-1",
};

const KNOWN_CUSTOM_DOMAIN_SLUGS: Record<string, string> = {
  "thetargetlibrary.in": "target-library",
  "thetargetlibrary.com": "target-library",
  "demo.thetargetlibrary.in": "demo-library",
};

const hostSlugCache = new Map<string, string | null>();
let directoryPromise: Promise<Array<{ slug?: string; subdomain?: string | null; name?: string }>> | null = null;

export function getSubdomainFromHost(host: string): string | null {
  if (!host || PLATFORM_HOSTS.has(host) || host.endsWith(".vercel.app")) {
    return null;
  }
  const parts = host.split(".");
  const hasSubdomain = host.endsWith(".localhost") ? parts.length >= 2 : parts.length >= 3;
  if (!hasSubdomain) return null;
  const sub = parts[0];
  const reserved = new Set(["www", "app", "api", "admin", "superadmin", "mail", "cdn", "assets"]);
  return reserved.has(sub) ? null : sub;
}

export function getPathSlug(pathname: string): string | null {
  if (pathname.startsWith("/l/")) {
    const parts = pathname.split("/");
    if (parts[2] && parts[2] !== "join" && parts[2] !== "student") {
      return decodeURIComponent(parts[2]);
    }
  }
  return null;
}

/**
 * Synchronously resolves the active library slug from URL path, query param,
 * known host/subdomain, or stored session. Never blindly defaults to "target-library".
 */
export function resolveClientTenantSlugSync(
  pathname: string,
  searchParams?: URLSearchParams | { get(name: string): string | null } | null
): string | null {
  const pathSlug = getPathSlug(pathname);
  if (pathSlug) return pathSlug;

  const querySlug = searchParams?.get("slug")?.trim();
  if (querySlug) return querySlug;

  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase().trim();
    if (KNOWN_CUSTOM_DOMAIN_SLUGS[host]) {
      return KNOWN_CUSTOM_DOMAIN_SLUGS[host];
    }
    if (hostSlugCache.has(host)) {
      const cached = hostSlugCache.get(host);
      if (cached) return cached;
    }
    const sub = getSubdomainFromHost(host);
    if (sub) {
      if (KNOWN_SUBDOMAIN_SLUGS[sub]) {
        return KNOWN_SUBDOMAIN_SLUGS[sub];
      }
      if (sub.endsWith("-library")) {
        return sub;
      }
    }

    const session = getStoredSession();
    if (session?.librarySlug) {
      return session.librarySlug;
    }

    const lastSlug = localStorage.getItem("library_last_slug");
    if (lastSlug && lastSlug !== "undefined" && lastSlug !== "null") {
      return lastSlug;
    }
  }

  return null;
}

/**
 * Asynchronously resolves the active library slug, including dynamic subdomain
 * lookup via /api/libraries?all=true when on a custom/wildcard subdomain.
 */
export async function resolveClientTenantSlugAsync(
  pathname: string,
  searchParams?: URLSearchParams | { get(name: string): string | null } | null
): Promise<string | null> {
  const pathSlug = getPathSlug(pathname);
  if (pathSlug) return pathSlug;

  const querySlug = searchParams?.get("slug")?.trim();
  if (querySlug) return querySlug;

  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase().trim();
    if (KNOWN_CUSTOM_DOMAIN_SLUGS[host]) {
      return KNOWN_CUSTOM_DOMAIN_SLUGS[host];
    }
    if (hostSlugCache.has(host)) {
      const cached = hostSlugCache.get(host);
      if (cached) return cached;
    }

    const sub = getSubdomainFromHost(host);
    if (sub) {
      if (KNOWN_SUBDOMAIN_SLUGS[sub]) {
        hostSlugCache.set(host, KNOWN_SUBDOMAIN_SLUGS[sub]);
        return KNOWN_SUBDOMAIN_SLUGS[sub];
      }
      if (sub.endsWith("-library")) {
        hostSlugCache.set(host, sub);
        return sub;
      }

      try {
        if (!directoryPromise) {
          directoryPromise = fetch("/api/libraries?all=true")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => (Array.isArray(data?.libraries) ? data.libraries : []))
            .catch(() => [])
            .finally(() => {
              directoryPromise = null;
            });
        }
        const libs = await directoryPromise;
        const match = libs.find(
          (lib) => lib.subdomain?.toLowerCase() === sub || lib.slug?.toLowerCase() === sub
        );
        if (match?.slug) {
          hostSlugCache.set(host, match.slug);
          return match.slug;
        }
      } catch {
        // fall through to session
      }
    }

    const session = getStoredSession();
    if (session?.librarySlug) {
      return session.librarySlug;
    }

    const lastSlug = localStorage.getItem("library_last_slug");
    if (lastSlug && lastSlug !== "undefined" && lastSlug !== "null") {
      return lastSlug;
    }
  }

  return null;
}
