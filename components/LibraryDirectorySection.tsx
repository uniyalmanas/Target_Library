"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { normalizeCity } from "@/lib/directory";

interface PublicShift {
  id: string;
  name: string;
  start_time?: string;
  end_time?: string;
  base_price?: number;
  sheet_price?: number;
}

interface DirectoryLibrarySettings {
  total_seats?: number | null;
  shifts_config?: PublicShift[] | null;
}

interface DirectoryLibrary {
  id: string;
  slug: string;
  subdomain?: string | null;
  name: string;
  city: string | null;
  address?: string | null;
  logo_url?: string | null;
  subscription_status?: "trial" | "active" | "expired" | "suspended";
  library_settings?: DirectoryLibrarySettings | DirectoryLibrarySettings[] | null;
}

function getSettings(lib: DirectoryLibrary): DirectoryLibrarySettings | null {
  if (!lib.library_settings) return null;
  return Array.isArray(lib.library_settings)
    ? lib.library_settings[0] || null
    : lib.library_settings;
}

function isHiddenDirectorySlug(slug: string): boolean {
  const s = slug.toLowerCase();
  return (
    s === "demo-library" ||
    s === "platform-config" ||
    s.startsWith("sys-") ||
    s.startsWith("testing-") ||
    s.includes("test-library")
  );
}

export default function LibraryDirectorySection() {
  const [search, setSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState<string>("all");
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [detectedCity, setDetectedCity] = useState<string | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const { data, isLoading } = useSWR<{ libraries?: DirectoryLibrary[] }>(
    "/api/libraries?all=true"
  );

  const libraries = useMemo(() => {
    const raw = data?.libraries || [];
    return raw
      .filter((lib) => lib.slug && !isHiddenDirectorySlug(lib.slug))
      .sort((a, b) => {
        const aActive = a.subscription_status === "active" ? 1 : 0;
        const bActive = b.subscription_status === "active" ? 1 : 0;
        if (aActive !== bActive) return bActive - aActive;
        const aSeats = getSettings(a)?.total_seats || 0;
        const bSeats = getSettings(b)?.total_seats || 0;
        return bSeats - aSeats;
      });
  }, [data]);

  const cities = useMemo(() => {
    const map = new Map<string, string>();
    for (const lib of libraries) {
      const normalized = normalizeCity(lib.city);
      if (normalized && !map.has(normalized.slug)) {
        map.set(normalized.slug, normalized.name);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [libraries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return libraries.filter((lib) => {
      const rawCity = (lib.city || "").trim();
      const normalizedCity = normalizeCity(rawCity)?.name || rawCity;
      const address = (lib.address || "").trim();
      if (selectedCity !== "all" && normalizedCity.toLowerCase() !== selectedCity.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        lib.name.toLowerCase().includes(q) ||
        rawCity.toLowerCase().includes(q) ||
        address.toLowerCase().includes(q) ||
        lib.slug.toLowerCase().includes(q)
      );
    });
  }, [libraries, search, selectedCity]);

  const handleNearMe = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoMessage("Location not supported on this browser.");
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`
          );
          const json = await res.json();
          const city =
            json?.address?.city ||
            json?.address?.town ||
            json?.address?.state_district ||
            json?.address?.county ||
            "";
          if (city) {
            setDetectedCity(city);
            const matched = cities.find(
              (c) =>
                c.toLowerCase().includes(city.toLowerCase()) ||
                city.toLowerCase().includes(c.toLowerCase())
            );
            if (matched) {
              setSelectedCity(matched);
              setGeoMessage(`Showing libraries near ${matched}`);
            } else {
              setSearch(city);
              setGeoMessage(`Detected ${city} — filtering matching libraries`);
            }
          } else {
            setGeoMessage("Could not detect your city name.");
          }
        } catch {
          setGeoMessage("Could not look up city from coordinates.");
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setGeoMessage("Location permission denied.");
      },
      { timeout: 8000 }
    );
  };

  return (
    <section id="directory" aria-labelledby="directory-heading" className="scroll-reveal py-20 sm:py-24 px-4 md:px-8 max-w-6xl mx-auto space-y-10">
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
          Student Discovery Portal
        </p>
        <h2
          id="directory-heading"
          className="text-balance font-black tracking-[-0.03em] leading-[1.08] text-foreground"
          style={{ fontSize: "clamp(1.85rem, 3.6vw, 2.75rem)" }}
        >
          Find a study library near you.
        </h2>
        <p className="text-pretty text-sm sm:text-[15px] text-text-muted leading-relaxed">
          Browse verified reading halls on KaroPadhai, compare seat counts, shift timings &amp; monthly fees, and book online.
        </p>
      </div>

      {/* Search & City Filter */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-3 bg-card-bg border border-panel-border rounded-[24px] p-3.5 shadow-xs">
        <div className="relative w-full lg:w-80">
          <svg
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search library, area, or city..."
            aria-label="Search study libraries"
            className="w-full pl-10 pr-3.5 py-2.5 rounded-full bg-background border border-panel-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>

        <div className="pill-balance items-center gap-1.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={handleNearMe}
            disabled={locating}
            className="px-3.5 py-2 rounded-full text-xs font-bold border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <span>{locating ? "Locating..." : detectedCity ? `Near ${detectedCity}` : "Near Me"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCity("all")}
            className={`px-3.5 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
              selectedCity === "all"
                ? "bg-foreground text-background border-foreground"
                : "bg-background border-panel-border text-text-muted hover:text-foreground"
            }`}
          >
            All ({libraries.length})
          </button>
          {cities.slice(0, 8).map((city) => (
            <button
              type="button"
              key={city}
              onClick={() => setSelectedCity(city)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
                selectedCity === city
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background border-panel-border text-text-muted hover:text-foreground"
              }`}
            >
              {city}
            </button>
          ))}
        </div>
      </div>

      {geoMessage && (
        <div className="text-center text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          {geoMessage}
        </div>
      )}

      {/* Library Cards */}
      {isLoading ? (
        <div className="text-center py-10 text-xs text-text-muted">Loading libraries directory...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-10 text-xs text-text-muted bg-card-bg border border-panel-border rounded-2xl">
          No matching libraries found. Try clearing your city filter or{" "}
          <Link href="/signup" className="text-rose-600 font-bold hover:underline">
            register your library free for 21 days →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((lib) => {
            const sett = getSettings(lib);
            const totalSeats = sett?.total_seats || null;
            const shifts = Array.isArray(sett?.shifts_config) ? sett.shifts_config : [];
            const prices = shifts
              .map((s) => Number(s.base_price || 0))
              .filter((p) => p > 0);
            const minPrice = prices.length > 0 ? Math.min(...prices) : null;
            const isVerified = lib.subscription_status === "active";
            const isExpanded = expandedSlug === lib.slug;

            return (
              <div
                key={lib.id || lib.slug}
                className="bg-card-bg border border-panel-border rounded-[28px] p-6 shadow-xs hover:border-foreground/20 hover:shadow-md transition-all flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Top Row: Logo + Name + Badges */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {lib.logo_url ? (
                        <img
                          src={lib.logo_url}
                          alt={lib.name}
                          loading="lazy"
                          width={48}
                          height={48}
                          className="w-12 h-12 rounded-2xl object-cover border border-panel-border shrink-0 bg-white"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-600 to-amber-500 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                          {lib.name.replace(/^the\s+/i, "").slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-black text-sm text-foreground truncate">
                            {lib.name}
                          </h3>
                          {isVerified && (
                            <span
                              title="Verified Active Library on KaroPadhai"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[9px] font-black uppercase border border-emerald-500/20 shrink-0"
                            >
                              ✓ Verified
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-muted truncate mt-0.5">
                          {lib.city || "India"}
                        </p>
                      </div>
                    </div>

                    {minPrice && (
                      <div className="text-right shrink-0">
                        <span className="text-[10px] text-text-muted block font-semibold">From</span>
                        <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                          ₹{minPrice}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Address (if set) */}
                  {lib.address && lib.address.trim() && (
                    <p className="text-xs text-text-muted line-clamp-2 leading-relaxed bg-background/70 rounded-2xl px-3.5 py-2.5 border border-panel-border/60">
                      {lib.address}
                    </p>
                  )}

                  {/* Quick Facility & Short URL Chips */}
                  <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-bold">
                    {totalSeats && (
                      <span className="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 tabular-nums">
                        {totalSeats} Seats
                      </span>
                    )}
                    {shifts.length > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 tabular-nums">
                        {shifts.length} Shift{shifts.length === 1 ? "" : "s"}
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full bg-neutral-500/8 text-text-muted font-mono text-[10px] truncate max-w-full">
                      {lib.subdomain ? `${lib.subdomain}.karopadhai.com` : `/l/${lib.slug}`}
                    </span>
                  </div>

                  {/* Expandable Shift & Fee Preview */}
                  {shifts.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setExpandedSlug(isExpanded ? null : lib.slug)}
                        className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <span>{isExpanded ? "Hide Shift Plans ▲" : "Inspect Shift Plans & Fees ▼"}</span>
                      </button>

                      {isExpanded && (
                        <div className="mt-2.5 space-y-1.5 bg-background border border-panel-border rounded-2xl p-3 text-xs">
                          {shifts.map((s) => (
                            <div
                              key={s.id || s.name}
                              className="flex items-center justify-between gap-2 py-1 border-b last:border-b-0 border-panel-border/60"
                            >
                              <span className="font-semibold text-text-main truncate">
                                {s.name}
                              </span>
                              <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                                {s.base_price ? `₹${s.base_price}/mo` : "—"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="flex items-center gap-2 pt-3 border-t border-panel-border">
                  {lib.subdomain ? (
                    <a
                      href={`https://${encodeURIComponent(lib.subdomain)}.karopadhai.com`}
                      className="flex-1 text-center px-3.5 py-2.5 rounded-full bg-background border border-panel-border hover:border-foreground/25 text-xs font-bold text-foreground transition"
                      title={`${lib.subdomain}.karopadhai.com`}
                    >
                      Visit Site ↗
                    </a>
                  ) : (
                    <Link
                      href={`/l/${encodeURIComponent(lib.slug)}/site`}
                      className="flex-1 text-center px-3.5 py-2.5 rounded-full bg-background border border-panel-border hover:border-foreground/25 text-xs font-bold text-foreground transition"
                    >
                      Visit Site ↗
                    </Link>
                  )}
                  <Link
                    href={`/l/${encodeURIComponent(lib.slug)}/join`}
                    className="flex-1 text-center px-3.5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition shadow-xs"
                  >
                    Book Seat →
                  </Link>
                  {lib.subdomain ? (
                    <a
                      href={`https://${encodeURIComponent(lib.subdomain)}.karopadhai.com/student`}
                      title={`${lib.name} Student Login`}
                      aria-label={`${lib.name} Student Login`}
                      className="w-9 h-9 rounded-full bg-background border border-panel-border hover:border-foreground/25 text-text-muted hover:text-foreground transition inline-flex items-center justify-center shrink-0"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <circle cx="9" cy="12" r="2" />
                        <path d="M14 10h4M14 14h3" />
                      </svg>
                    </a>
                  ) : (
                    <Link
                      href={`/l/${encodeURIComponent(lib.slug)}/student`}
                      title={`${lib.name} Student Login`}
                      aria-label={`${lib.name} Student Login`}
                      className="w-9 h-9 rounded-full bg-background border border-panel-border hover:border-foreground/25 text-text-muted hover:text-foreground transition inline-flex items-center justify-center shrink-0"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <circle cx="9" cy="12" r="2" />
                        <path d="M14 10h4M14 14h3" />
                      </svg>
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
