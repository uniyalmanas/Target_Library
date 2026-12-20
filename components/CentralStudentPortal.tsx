"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import ThemeToggle from "@/lib/ThemeToggle";

export interface StudentPortalLibraryItem {
  id: string;
  slug: string;
  name: string;
  city: string;
  subdomain: string | null;
  logo_url: string | null;
  portalUrl: string;
  siteUrl: string;
}

interface MatchedLibrary {
  slug: string;
  name: string;
  city: string | null;
  subdomain: string | null;
  portalUrl: string;
}

export default function CentralStudentPortal({
  libraries,
}: {
  libraries: StudentPortalLibraryItem[];
}) {
  const [search, setSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState("all");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [matchedLibs, setMatchedLibs] = useState<MatchedLibrary[]>([]);

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const lib of libraries) {
      if (lib.city) set.add(lib.city);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [libraries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return libraries.filter((lib) => {
      if (selectedCity !== "all" && lib.city !== selectedCity) return false;
      if (!q) return true;
      return (
        lib.name.toLowerCase().includes(q) ||
        lib.city.toLowerCase().includes(q) ||
        (lib.subdomain || "").toLowerCase().includes(q)
      );
    });
  }, [libraries, search, selectedCity]);

  // If returning from Google OAuth to /student?lookup=1, auto-find linked library
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("lookup") !== "1") return;

    let active = true;
    (async () => {
      try {
        let accessToken: string | null = null;
        if (window.location.hash.includes("access_token")) {
          const hp = new URLSearchParams(window.location.hash.substring(1));
          accessToken = hp.get("access_token");
        }
        if (!accessToken) {
          const { data } = await supabase.auth.getSession();
          accessToken = data.session?.access_token || null;
        }
        if (!accessToken || !active) return;

        const res = await fetch("/api/student/lookup-library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access_token: accessToken }),
        });
        const json = (await res.json()) as {
          error?: string;
          email?: string;
          libraries?: MatchedLibrary[];
        };
        if (!active) return;
        if (!res.ok) {
          setLookupMsg(json.error || "Could not look up your library.");
          return;
        }
        const list = json.libraries || [];
        if (list.length === 1) {
          window.location.replace(list[0].portalUrl);
          return;
        }
        if (list.length > 1) {
          setMatchedLibs(list);
          setLookupMsg(`Found ${list.length} libraries linked to ${json.email || "your Google account"}. Choose one below:`);
        } else {
          setLookupMsg(
            `No library is linked to ${json.email || "this Google account"} yet. Pick your library below to link your registered mobile number once.`
          );
        }
      } catch {
        if (active) setLookupMsg("Could not check your Google account right now. Pick your library below.");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleFindWithGoogle = async () => {
    setGoogleLoading(true);
    setLookupMsg(null);
    try {
      const redirectTo = `${window.location.origin}/student?lookup=1`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        setLookupMsg(error.message || "Google sign-in could not start.");
        setGoogleLoading(false);
      }
    } catch (err: unknown) {
      setLookupMsg(err instanceof Error ? err.message : "Google sign-in failed.");
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-background/85 backdrop-blur-xl border-b border-panel-border px-4 md:px-8">
        <div className="max-w-6xl mx-auto h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <img
              src="/libraryos-logo.png"
              alt="KaroPadhai"
              width={32}
              height={32}
              className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 border border-panel-border"
            />
            <span className="font-black text-sm tracking-[0.12em] text-foreground">
              KARO<span className="text-rose-600 dark:text-rose-400">PADHAI</span>
            </span>
          </Link>
          <nav className="hidden sm:flex items-center gap-6 text-xs font-semibold text-text-muted">
            <Link href="/libraries" className="hover:text-foreground transition">Find Libraries</Link>
            <Link href="/features" className="hover:text-foreground transition">Features</Link>
            <Link href="/contact" className="hover:text-foreground transition">Support</Link>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <Link
              href="/login"
              className="px-3.5 py-2 rounded-full border border-panel-border bg-card-bg hover:border-foreground/25 text-xs font-bold transition whitespace-nowrap"
            >
              Owner Login
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 md:px-8 py-12 sm:py-16 space-y-10">
        {/* Hero */}
        <section className="text-center max-w-2xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] font-extrabold uppercase tracking-[0.14em]">
            Student Portal
          </span>
          <h1
            className="text-balance font-black tracking-[-0.035em] leading-[1.06] text-foreground"
            style={{ fontSize: "clamp(2rem, 4.4vw, 3.25rem)" }}
          >
            Access your seat, fee receipts &amp; reviews.
          </h1>
          <p className="text-pretty text-sm sm:text-base text-text-muted leading-relaxed">
            Already studying at a library powered by KaroPadhai? Find your library automatically with Google or select it below to sign in.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleFindWithGoogle}
              disabled={googleLoading}
              className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-foreground text-background hover:opacity-90 text-sm font-bold transition inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>{googleLoading ? "Opening Google..." : "Find My Library with Google"}</span>
            </button>
            <Link
              href="/libraries"
              className="w-full sm:w-auto px-6 py-3.5 rounded-full border border-panel-border bg-card-bg hover:border-foreground/25 text-foreground text-sm font-bold transition text-center"
            >
              Looking for a Library? →
            </Link>
          </div>
        </section>

        {/* Google Lookup Status / Multi-library matches */}
        {lookupMsg && (
          <section className="max-w-2xl mx-auto rounded-2xl border border-panel-border bg-card-bg p-5 text-sm space-y-3">
            <p className="text-text-muted leading-relaxed">{lookupMsg}</p>
            {matchedLibs.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {matchedLibs.map((m) => (
                  <a
                    key={m.slug}
                    href={m.portalUrl}
                    className="px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-between transition"
                  >
                    <span className="truncate">{m.name}</span>
                    <span>Open →</span>
                  </a>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Searchable Library Picker */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card-bg border border-panel-border rounded-3xl p-4">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your study library or city..."
              aria-label="Search study library"
              className="flex-1 bg-background border border-panel-border rounded-full px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            {cities.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCity("all")}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                    selectedCity === "all"
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background border-panel-border text-text-muted"
                  }`}
                >
                  All
                </button>
                {cities.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedCity(c)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                      selectedCity === c
                        ? "bg-foreground text-background border-foreground"
                        : "bg-background border-panel-border text-text-muted"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-12 bg-card-bg border border-panel-border rounded-3xl text-sm text-text-muted">
              No matching library found. Try another search or check with your library reception desk for their direct link.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((lib) => (
                <article
                  key={lib.id}
                  className="bg-card-bg border border-panel-border rounded-[24px] p-5 flex flex-col justify-between gap-4 hover:border-foreground/20 transition"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {lib.logo_url ? (
                      <img
                        src={lib.logo_url}
                        alt={lib.name}
                        width={44}
                        height={44}
                        className="w-11 h-11 rounded-2xl object-cover border border-panel-border shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 font-black text-sm flex items-center justify-center shrink-0">
                        {lib.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="font-black text-sm text-foreground truncate">{lib.name}</h2>
                      <p className="text-xs text-text-muted truncate">{lib.city}</p>
                      <p className="text-[10px] font-mono text-text-muted truncate mt-1">
                        {lib.subdomain ? `${lib.subdomain}.karopadhai.com/student` : `/l/${lib.slug}/student`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-3 border-t border-panel-border">
                    <a
                      href={lib.portalUrl}
                      className="flex-1 text-center px-4 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition"
                    >
                      Student Login →
                    </a>
                    <a
                      href={lib.siteUrl}
                      className="px-3.5 py-2.5 rounded-full border border-panel-border bg-background hover:border-foreground/25 text-xs font-bold text-foreground transition"
                    >
                      Site
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
