"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, Suspense, useCallback } from "react";
import ThemeToggle from "@/lib/ThemeToggle";
import { getStoredSession, setStoredSession, isSuperAdminAuthenticated, isOwnerAuthorizedForSlug } from "@/lib/auth";
import LibraryLogo from "@/lib/LibraryLogo";

import { isDemoSlug, getLibraryAccessStatus } from "./tenant";
import { fetchLibrarySettingsCached } from "./clientTenantCache";
import { resolveClientTenantSlugSync, resolveClientTenantSlugAsync } from "./clientTenantSlug";

interface LibraryHeaderInfo {
  name: string;
  logoUrl: string | null;
  totalSeats: number;
  isTrial?: boolean;
  trialDaysLeft?: number;
}

// In-memory cache across tab switches within the session
const headerCache: Record<string, LibraryHeaderInfo> = {
  "target-library": {
    name: "The Target Library",
    logoUrl: "/lib-logo.png",
    totalSeats: 297,
  },
  "demo-library": {
    name: "KaroPadhai Demo Lounge",
    logoUrl: null,
    totalSeats: 200,
  },
  "demo": {
    name: "KaroPadhai Demo Lounge",
    logoUrl: null,
    totalSeats: 200,
  },
};

function HeaderNavbarContent() {
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();

  // Helper to extract active slug from pathname or query param
  const getUrlSlug = useCallback((): string | null => {
    if (pathname.startsWith("/l/")) {
      const parts = pathname.split("/");
      if (parts[2] && parts[2] !== "join" && parts[2] !== "student") {
        return decodeURIComponent(parts[2]);
      }
    }
    const qSlug = searchParams.get("slug");
    if (qSlug) return qSlug;
    return null;
  }, [pathname, searchParams]);

  const initialSlug = resolveClientTenantSlugSync(pathname, searchParams) || "";

  const [activeSlug, setActiveSlug] = useState<string>(initialSlug);
  const [libInfo, setLibInfo] = useState<LibraryHeaderInfo>(() => {
    if (initialSlug && headerCache[initialSlug]) return headerCache[initialSlug];
    return {
      name:
        initialSlug === "target-library"
          ? "The Target Library"
          : isDemoSlug(initialSlug)
          ? "KaroPadhai Demo Lounge"
          : initialSlug
          ? initialSlug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
          : "Study Library",
      logoUrl: initialSlug === "target-library" ? "/lib-logo.png" : null,
      totalSeats: isDemoSlug(initialSlug) ? 200 : 297,
    };
  });
  const [isOwner, setIsOwner] = useState(false);
  const [branches, setBranches] = useState<
    Array<{ id: string; slug: string; subdomain: string | null; name: string; city: string | null; isMain: boolean }>
  >([]);
  const [switchingBranch, setSwitchingBranch] = useState(false);

  // Synchronize active slug and owner authentication role
  useEffect(() => {
    let cancelled = false;
    const syncSlugAndRole = async () => {
      const effective = await resolveClientTenantSlugAsync(pathname, searchParams);
      if (cancelled || !effective) return;

      const session = getStoredSession();
      setActiveSlug(effective);

      const isDemo = isDemoSlug(effective);
      if (session?.role === "staff" && !session?.isMaster) {
        setIsOwner(false);
        return;
      }
      const isOwnerAuth =
        isSuperAdminAuthenticated() ||
        session?.isMaster ||
        isOwnerAuthorizedForSlug(effective) ||
        (typeof window !== "undefined" && (
          sessionStorage.getItem("target_lib_owner_auth") === "true" ||
          localStorage.getItem("target_lib_owner_auth") === "true"
        ));

      let hasOwner = false;
      if (isOwnerAuth) {
        hasOwner = true;
      } else if (isDemo) {
        hasOwner = true;
      } else if (session?.role === "owner" || session?.role === "superadmin") {
        hasOwner = true;
      } else {
        hasOwner = false;
      }

      setIsOwner(hasOwner);
    };

    syncSlugAndRole();
    return () => {
      cancelled = true;
    };
  }, [pathname, searchParams]);

  // Fetch or load cached library settings & branding
  const loadLibraryInfo = useCallback(async (slug: string, force = false) => {
    if (!force && headerCache[slug]) {
      setLibInfo(headerCache[slug]);
      return;
    }

    try {
      const data = await fetchLibrarySettingsCached(slug, force);
      if (data) {
        const access = getLibraryAccessStatus(data.library);
        const info: LibraryHeaderInfo = {
          name: data.library?.name || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          logoUrl: data.library?.logo_url || null,
          totalSeats: data.settings?.total_seats || 297,
          isTrial: access.isTrial && !access.isBlocked && !isDemoSlug(slug),
          trialDaysLeft: access.trialDaysRemaining,
        };
        headerCache[slug] = info;
        setLibInfo(info);
      }
    } catch {
      // Keep existing or fallback state
    }
  }, []);

  useEffect(() => {
    if (activeSlug) {
      loadLibraryInfo(activeSlug);
    }
  }, [activeSlug, loadLibraryInfo]);

  // Fetch brand branches for Owner 1-click branch switcher
  useEffect(() => {
    let cancelled = false;
    if (!isOwner || !activeSlug || isDemoSlug(activeSlug)) {
      setBranches([]);
      return;
    }
    const session = getStoredSession();
    const headers: HeadersInit = session?.token
      ? { Authorization: `Bearer ${session.token}` }
      : {};
    fetch(`/api/libraries/${encodeURIComponent(activeSlug)}/branches`, {
      credentials: "include",
      headers,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.branches) && data.branches.length > 1) {
          setBranches(data.branches);
        } else if (!cancelled) {
          setBranches([]);
        }
      })
      .catch(() => {
        if (!cancelled) setBranches([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isOwner, activeSlug]);

  const handleSwitchBranch = async (toSlug: string) => {
    if (!toSlug || toSlug === activeSlug || switchingBranch) return;
    setSwitchingBranch(true);
    try {
      const session = getStoredSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.token) headers.Authorization = `Bearer ${session.token}`;
      const res = await fetch("/api/auth/switch-branch", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ fromSlug: activeSlug, toSlug }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to switch branch");
      }
      if (data.user && data.token) {
        setStoredSession({
          role: data.user.role,
          libraryId: data.user.libraryId || "",
          librarySlug: data.user.slug || toSlug,
          username: data.user.username,
          fullName: data.user.fullName,
          isMaster: Boolean(data.user.isMaster),
          token: data.token,
        });
      }
      if (typeof window !== "undefined") {
        localStorage.setItem("library_last_slug", toSlug);
        window.dispatchEvent(new Event("auth-changed"));
        window.location.assign(`/l/${encodeURIComponent(toSlug)}`);
      }
    } catch {
      setSwitchingBranch(false);
    }
  };

  // Listen for real-time library updates (e.g. name or logo saved in settings)
  useEffect(() => {
    const handleSettingsUpdated = () => {
      if (activeSlug) {
        delete headerCache[activeSlug];
        loadLibraryInfo(activeSlug, true);
      }
    };

    window.addEventListener("library-settings-updated", handleSettingsUpdated);
    return () => {
      window.removeEventListener("library-settings-updated", handleSettingsUpdated);
    };
  }, [activeSlug, loadLibraryInfo]);

  // Exclude navbar from public landing, login, registration, and isolated student/public site views
  const isExcluded =
    pathname === "/" ||
    pathname === "/libraries" ||
    pathname.startsWith("/libraries/") ||
    pathname === "/library-management-app" ||
    pathname === "/features" ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname.startsWith("/superadmin") ||
    pathname.endsWith("/join") ||
    pathname.endsWith("/student") ||
    pathname.endsWith("/site") ||
    pathname.startsWith("/receipts/");

  if (isExcluded) {
    return null;
  }

  // Determine active route highlighting
  const isDeskActive = pathname === `/l/${activeSlug}` || pathname === "/desk" || (pathname === "/" && activeSlug === "target-library");
  const isMembersActive = pathname.startsWith(`/l/${activeSlug}/members`) || pathname.startsWith("/members");
  const isCollectionsActive = pathname.startsWith(`/l/${activeSlug}/collections`) || pathname.startsWith("/collections");
  const isDueFeesActive = pathname.startsWith(`/l/${activeSlug}/due-fees`) || pathname.startsWith("/due-fees");
  const isExpensesActive = pathname.startsWith(`/l/${activeSlug}/expenses`) || pathname.startsWith("/expenses");
  const isPrintActive = pathname.startsWith(`/l/${activeSlug}/print`);
  const isDashboardActive = pathname.startsWith(`/l/${activeSlug}/dashboard`) || pathname.startsWith("/dashboard");
  const isLogsActive = pathname.startsWith(`/l/${activeSlug}/logs`);
  const isSettingsActive = pathname.startsWith(`/l/${activeSlug}/settings`);
  const isNewReceiptActive = pathname.startsWith(`/l/${activeSlug}/new-receipt`) || pathname.startsWith("/new-receipt");

  return (
    <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-md border-b border-panel-border px-3 sm:px-6 py-2 md:py-2.5 transition-colors print:hidden">
      <div className="w-full sm:max-w-[96vw] 2xl:max-w-[1750px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-3">
        {/* Row 1: Brand on Left, Quick Mobile Controls on Right */}
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 w-full min-w-0 md:w-auto">
          {/* Brand Info */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 md:flex-initial">
            <LibraryLogo
              slug={activeSlug}
              logoUrl={libInfo.logoUrl}
              name={libInfo.name}
              size="md"
            />
            <div className="flex flex-col min-w-0 justify-center">
              <Link
                href={`/l/${activeSlug}`}
                className="text-sm sm:text-base font-black tracking-tight text-text-main hover:opacity-90 transition-opacity truncate leading-tight"
              >
                {libInfo.name}
              </Link>
              <div className="flex items-center gap-1 mt-0.5">
                {isDemoSlug(activeSlug) ? (
                  <span className="text-[9px] font-bold px-2 py-0.2 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 whitespace-nowrap flex items-center gap-1 leading-normal">
                    <span>✨</span> Demo Lounge
                  </span>
                ) : libInfo.isTrial ? (
                  <span className="text-[9px] font-bold px-2 py-0.2 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 whitespace-nowrap flex items-center gap-1 leading-normal">
                    <span>⏳</span> 21-Day Trial ({libInfo.trialDaysLeft}d)
                  </span>
                ) : (
                  <span className="text-[9px] font-bold px-2 py-0.2 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 whitespace-nowrap leading-normal">
                    {isOwner ? "👑 Owner Desk" : "💻 Front Desk"}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Mobile-Only Action Utilities */}
          <div className="flex md:hidden items-center gap-1 shrink-0">
            {isOwner && branches.length > 1 && (
              <select
                aria-label="Switch branch"
                value={activeSlug}
                disabled={switchingBranch}
                onChange={(e) => handleSwitchBranch(e.target.value)}
                className="max-w-[96px] bg-card-bg border border-sky-500/40 text-sky-700 dark:text-sky-300 text-[11px] font-extrabold rounded-xl px-1.5 py-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-60 truncate"
                title="Switch between your library branches"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.slug}>
                    🏢 {b.name}{b.isMain ? " (Main)" : ""}
                  </option>
                ))}
              </select>
            )}

            <Link
              href={`/l/${activeSlug}/new-receipt`}
              className={`px-2 py-1.5 rounded-xl text-[11px] font-extrabold shadow-sm transition active:scale-95 whitespace-nowrap ${
                isNewReceiptActive
                  ? "bg-rose-700 text-white"
                  : "bg-rose-600 hover:bg-rose-500 text-white"
              }`}
              title="Walk-in Admission"
            >
              + Admit
            </Link>
            <Link
              href={`/login?slug=${encodeURIComponent(activeSlug)}`}
              className="p-1.5 rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-500/10 text-text-muted hover:text-text-main text-xs font-bold transition flex items-center justify-center"
              title="Switch Workspace / Logout"
            >
              🚪
            </Link>
            <ThemeToggle />
          </div>
        </div>

        {/* Row 2 on mobile, Right column on desktop: Navigation Pill & Desktop Utilities */}
        <div className="flex items-center justify-between md:justify-end gap-2 w-full md:w-auto min-w-0 flex-1">
          {/* Main Navigation Pill - Wraps cleanly on mobile so all buttons remain visible */}
          <nav className="flex flex-wrap md:flex-nowrap items-center bg-card-bg border border-panel-border rounded-xl p-1 gap-1 shadow-xs md:overflow-x-auto min-w-0 w-full md:w-auto max-w-full scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <Link
              href={`/l/${activeSlug}`}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                isDeskActive
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 font-extrabold shadow-2xs"
                  : "text-text-muted hover:text-text-main hover:bg-neutral-500/10"
              }`}
            >
              <span>🪑</span> Desk
            </Link>

            <Link
              href={`/l/${activeSlug}/members`}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                isMembersActive
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 font-extrabold shadow-2xs"
                  : "text-text-muted hover:text-text-main hover:bg-neutral-500/10"
              }`}
            >
              <span>👥</span> Members
            </Link>

            <Link
              href={`/l/${activeSlug}/collections`}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                isCollectionsActive
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 font-extrabold shadow-2xs"
                  : "text-text-muted hover:text-text-main hover:bg-neutral-500/10"
              }`}
            >
              <span>💰</span> Daily Fees
            </Link>

            <Link
              href={`/l/${activeSlug}/due-fees`}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                isDueFeesActive
                  ? "bg-blue-500/20 text-blue-600 dark:text-blue-400 font-extrabold shadow-2xs"
                  : "text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
              }`}
            >
              <span>🔵</span> Due Fees
            </Link>

            {/* Owner-Only Privileged Links */}
            {isOwner && (
              <>
                <Link
                  href={`/l/${activeSlug}/expenses`}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    isExpensesActive
                      ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 font-extrabold shadow-2xs"
                      : "text-text-muted hover:text-text-main hover:bg-neutral-500/10"
                  }`}
                  title="Daily Operational Expenses & Real Net In-Hand Profit Ledger"
                >
                  <span>📉</span> Expenses
                </Link>

                <Link
                  href={`/l/${activeSlug}/join`}
                  className="px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  title="Open Student Entrance QR Code"
                >
                  <span>📱</span> Door QR
                </Link>

                <Link
                  href={`/l/${activeSlug}/print`}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    isPrintActive
                      ? "bg-rose-500/20 text-rose-600 dark:text-rose-400 font-extrabold shadow-2xs"
                      : "text-text-muted hover:text-text-main hover:bg-neutral-500/10"
                  }`}
                  title="Printable Entrance Door Posters, Wi-Fi Stands, and Counter Tent Cards"
                >
                  <span>🖨️</span> Posters
                </Link>

                <Link
                  href={`/l/${activeSlug}/dashboard`}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    isDashboardActive
                      ? "bg-purple-500/20 text-purple-600 dark:text-purple-400 font-extrabold shadow-2xs"
                      : "text-purple-600 dark:text-purple-400 hover:bg-purple-500/10"
                  }`}
                >
                  <span>📊</span> Dashboard
                </Link>

                <Link
                  href={`/l/${activeSlug}/logs`}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    isLogsActive
                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-extrabold shadow-2xs"
                      : "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                  }`}
                  title="Owner Audit Logs & Live Database Health Check"
                >
                  <span>🛡️</span> Logs
                </Link>

                <Link
                  href={`/l/${activeSlug}/settings`}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    isSettingsActive
                      ? "bg-amber-500/20 text-amber-600 dark:text-amber-400 font-extrabold shadow-2xs"
                      : "text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                  }`}
                >
                  <span>👑</span> Settings
                </Link>
              </>
            )}
          </nav>

          {/* Desktop-Only Actions - Fixed and always visible */}
          <div className="hidden md:flex items-center gap-1.5 lg:gap-2 shrink-0">
            {isDemoSlug(activeSlug) && (
              <Link
                href="/signup"
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-xs font-black shadow-sm shadow-rose-600/20 transition active:scale-95 whitespace-nowrap"
              >
                Launch 🚀
              </Link>
            )}

            {isOwner && branches.length > 1 && (
              <select
                aria-label="Switch branch"
                value={activeSlug}
                disabled={switchingBranch}
                onChange={(e) => handleSwitchBranch(e.target.value)}
                className="max-w-[160px] bg-card-bg border border-sky-500/40 text-sky-700 dark:text-sky-300 text-xs font-extrabold rounded-xl px-2.5 py-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-60"
                title="Switch between your library branches"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.slug}>
                    🏢 {b.name}{b.isMain ? " (Main)" : ""}
                  </option>
                ))}
              </select>
            )}

            <Link
              href={`/l/${activeSlug}/new-receipt`}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shadow-sm transition active:scale-95 whitespace-nowrap shrink-0 ${
                isNewReceiptActive
                  ? "bg-rose-700 text-white ring-2 ring-rose-500 ring-offset-2 ring-offset-background"
                  : "bg-rose-600 hover:bg-rose-500 text-white"
              }`}
            >
              + Walk-in<span className="hidden xl:inline"> Admission</span>
            </Link>

            <Link
              href={`/login?slug=${encodeURIComponent(activeSlug)}`}
              className="px-2 sm:px-2.5 py-1.5 rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-500/10 text-text-muted hover:text-text-main text-xs font-bold transition flex items-center gap-1 shrink-0"
              title="Switch Workspace or Portal"
            >
              <span>🚪</span>
              <span className="hidden lg:inline">Switch</span>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}

export default function HeaderNavbar() {
  return (
    <Suspense fallback={null}>
      <HeaderNavbarContent />
    </Suspense>
  );
}
