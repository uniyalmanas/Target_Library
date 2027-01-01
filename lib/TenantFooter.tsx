"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import { fetchLibrarySettingsCached } from "./clientTenantCache";
import { resolveClientTenantSlugAsync } from "./clientTenantSlug";

const PLATFORM_PUBLIC_PREFIXES = [
  "/libraries",
  "/features",
  "/library-management-app",
  "/partners",
  "/contact",
  "/terms",
  "/privacy",
  "/refund",
];

function formatSlugFallback(slug: string): string {
  return slug
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function TenantFooterContent() {
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const [libraryName, setLibraryName] = useState<string>("");
  const [resolvedSlug, setResolvedSlug] = useState<string | null>(null);

  const isPlatformPublicPage = PLATFORM_PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  // Pages that already render their own footer or are full-screen/kiosk/print/auth views
  const shouldHide =
    pathname === "/" ||
    pathname === "/desk" ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/student" ||
    pathname === "/import" ||
    pathname === "/export-cache" ||
    pathname.startsWith("/superadmin") ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/receipts/") ||
    pathname.endsWith("/join") ||
    pathname.endsWith("/student") ||
    pathname.endsWith("/print") ||
    pathname.endsWith("/site") ||
    (pathname.startsWith("/l/") && !pathname.includes("/settings"));

  useEffect(() => {
    if (shouldHide || isPlatformPublicPage) return;

    let isMounted = true;

    const loadFooterLibrary = async () => {
      const slug = await resolveClientTenantSlugAsync(pathname, searchParams);
      if (!isMounted) return;
      setResolvedSlug(slug);

      if (!slug) {
        setLibraryName("");
        return;
      }

      const cached = await fetchLibrarySettingsCached(slug);
      if (!isMounted) return;
      if (cached?.library?.name) {
        setLibraryName(cached.library.name);
      } else {
        setLibraryName(formatSlugFallback(slug));
      }
    };

    loadFooterLibrary();

    return () => {
      isMounted = false;
    };
  }, [pathname, searchParams, shouldHide, isPlatformPublicPage]);

  if (shouldHide) {
    return null;
  }

  const year = new Date().getFullYear();

  if (isPlatformPublicPage) {
    return (
      <footer className="border-t border-panel-border bg-background/60 py-6 mt-auto text-xs text-text-muted print:hidden">
        <div className="w-full max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <div>
            &copy; {year}{" "}
            <Link href="/" className="font-bold text-foreground hover:underline">
              KaroPadhai (Karo Padhai)
            </Link>{" "}
            &bull; Study Library Management Platform
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/libraries" className="hover:text-foreground transition">Libraries</Link>
            <Link href="/features" className="hover:text-foreground transition">Features</Link>
            <Link href="/partners" className="hover:text-foreground transition">Partners</Link>
            <Link href="/contact" className="hover:text-foreground transition">Contact</Link>
            <Link href="/terms" className="hover:text-foreground transition">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground transition">Privacy</Link>
          </nav>
        </div>
      </footer>
    );
  }

  if (!resolvedSlug) {
    return null;
  }

  return (
    <footer className="border-t border-panel-border bg-background/50 py-5 mt-auto text-center text-xs text-text-muted print:hidden">
      <div className="w-full sm:max-w-[96vw] 2xl:max-w-[1750px] mx-auto px-3 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>
          &copy; {year} {libraryName || formatSlugFallback(resolvedSlug)}
        </span>
        <span>
          Powered by{" "}
          <a
            href="https://www.karopadhai.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-foreground hover:underline"
          >
            KaroPadhai
          </a>
        </span>
      </div>
    </footer>
  );
}

export default function TenantFooter() {
  return (
    <Suspense fallback={null}>
      <TenantFooterContent />
    </Suspense>
  );
}
