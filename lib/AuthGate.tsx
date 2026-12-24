"use client";

import { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getStoredSession } from "@/lib/auth";

// Client-side route gate; actual authorization is enforced by HTTP-only session cookies on the server.

function isPathPublic(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/libraries" ||
    pathname.startsWith("/libraries/") ||
    pathname === "/library-management-app" ||
    pathname === "/features" ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/contact" ||
    pathname === "/terms" ||
    pathname === "/privacy" ||
    pathname === "/refund" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/auth/callback" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/receipts/") ||
    pathname === "/l/demo-library" ||
    pathname.startsWith("/l/demo-library/") ||
    pathname.endsWith("/student") ||
    pathname.endsWith("/join") ||
    pathname.endsWith("/site") ||
    pathname.endsWith("/terms") ||
    pathname.startsWith("/superadmin")
  );
}

function checkClientAuth(pathname: string): boolean {
  if (isPathPublic(pathname)) return true;
  if (typeof window === "undefined") return false;

  const authStatus =
    sessionStorage.getItem("target_lib_auth") ||
    localStorage.getItem("target_lib_auth");
  const stored = getStoredSession();

  let pathSlug: string | null = null;
  if (pathname.startsWith("/l/")) {
    const parts = pathname.split("/");
    if (parts[2]) pathSlug = decodeURIComponent(parts[2]).toLowerCase();
  }
  const currentSearch = typeof window !== "undefined" ? window.location.search : "";
  const querySlug = new URLSearchParams(currentSearch).get("slug")?.toLowerCase();
  const requiredSlug = pathSlug || querySlug;

  const hasValidAuth =
    authStatus === "true" ||
    sessionStorage.getItem("target_lib_owner_auth") === "true" ||
    localStorage.getItem("target_lib_owner_auth") === "true";

  if (!hasValidAuth) return false;

  const isSuperAdmin = stored?.role === "superadmin" || stored?.isMaster;
  if (isSuperAdmin) return true;

  const storedSlug = (stored?.librarySlug || localStorage.getItem("library_last_slug") || "").toLowerCase();

  // If there's no specific slug required by this URL, or no stored slug yet, or slugs match
  if (!requiredSlug || !storedSlug || storedSlug === requiredSlug) {
    return true;
  }

  return false;
}

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  const router = useRouter();

  // Initialize state synchronously based on current storage & path to prevent flashes
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return checkClientAuth(pathname);
  });
  const [checking, setChecking] = useState<boolean>(false);

  const verifyAndRedirect = useCallback(() => {
    if (isPathPublic(pathname)) {
      setIsAuthenticated(true);
      setChecking(false);
      return;
    }

    const valid = checkClientAuth(pathname);
    if (valid) {
      setIsAuthenticated(true);
      setChecking(false);
    } else {
      setIsAuthenticated(false);
      setChecking(false);

      // Compute redirect destination
      let pathSlug: string | null = null;
      if (pathname.startsWith("/l/")) {
        const parts = pathname.split("/");
        if (parts[2]) pathSlug = decodeURIComponent(parts[2]);
      }
      const currentSearch = typeof window !== "undefined" ? window.location.search : "";
      const slugFromUrl = new URLSearchParams(currentSearch).get("slug");
      let hostSub: string | null = null;
      if (typeof window !== "undefined") {
        const host = window.location.hostname.toLowerCase();
        const parts = host.split(".");
        const isSub = host.endsWith(".localhost") ? parts.length >= 2 : parts.length >= 3;
        const reserved = new Set(["www", "app", "api", "admin", "superadmin", "mail", "cdn", "assets"]);
        if (isSub && !host.endsWith(".vercel.app") && !reserved.has(parts[0])) {
          hostSub = parts[0] === "target" ? "target-library" : parts[0];
        }
      }
      const stored = typeof window !== "undefined" ? getStoredSession() : null;
      const storedSlug = typeof window !== "undefined" ? localStorage.getItem("library_last_slug") : null;
      const effectiveSlug = pathSlug || slugFromUrl || hostSub || stored?.librarySlug || storedSlug;
      const target = effectiveSlug ? `/login?slug=${encodeURIComponent(effectiveSlug)}` : "/login";

      router.replace(target);
    }
  }, [pathname, router]);

  useEffect(() => {
    verifyAndRedirect();
  }, [verifyAndRedirect]);

  // Listen to cross-component auth updates
  useEffect(() => {
    const handleAuthEvent = () => {
      const valid = checkClientAuth(pathname);
      if (valid) {
        setIsAuthenticated(true);
        setChecking(false);
      }
    };

    window.addEventListener("auth-changed", handleAuthEvent);
    window.addEventListener("storage", handleAuthEvent);
    return () => {
      window.removeEventListener("auth-changed", handleAuthEvent);
      window.removeEventListener("storage", handleAuthEvent);
    };
  }, [pathname]);

  if (!isAuthenticated && !isPathPublic(pathname)) {
    return null;
  }

  return <>{children}</>;
}
