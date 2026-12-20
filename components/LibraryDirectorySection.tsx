"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import Link from "next/link";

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
    const set = new Set<string>();
    for (const lib of libraries) {
      if (lib.city && lib.city.trim()) {
        set.add(lib.city.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [libraries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return libraries.filter((lib) => {
      const city = (lib.city || "").trim();
      const address = (lib.address || "").trim();
      if (selectedCity !== "all" && city.toLowerCase() !== selectedCity.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        lib.name.toLowerCase().includes(q) ||
        city.toLowerCase().includes(q) ||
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
    <section id="directory" className="py-16 px-4 md:px-8 max-w-6xl mx-auto space-y-8">
      <div className="text-center space-y-2 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
          <span>🏫</span>
          <span>Student Discovery Portal</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
          Find a Study Library Near You
        </h2>
        <p className="text-xs sm:text-sm text-text-muted">
          Browse verified study libraries on KaroPadhai, inspect seat capacity, shift timings &amp; monthly fees, and book your seat online.
        </p>
      </div>

      {/* Search & City Filter */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-3 bg-card-bg border border-panel-border rounded-2xl p-3.5 shadow-sm">
        <div className="relative w-full lg:w-80">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">
            🔍
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by library, area, or city..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-background border border-panel-border text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap w-full lg:w-auto">
          <button
            type="button"
            onClick={handleNearMe}
            disabled={locating}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer disabled:opacity-50"
          >
            {locating ? "Locating..." : detectedCity ? `📍 Near ${detectedCity}` : "📍 Near Me"}
          </button>
          <button
            type="button"
            onClick={() => setSelectedCity("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              selectedCity === "all"
                ? "bg-rose-600 text-white border-rose-600"
                : "bg-background border-panel-border text-text-muted hover:text-text-main"
            }`}
          >
            All Cities ({libraries.length})
          </button>
          {cities.slice(0, 8).map((city) => (
            <button
              type="button"
              key={city}
              onClick={() => setSelectedCity(city)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                selectedCity === city
                  ? "bg-rose-600 text-white border-rose-600"
                  : "bg-background border-panel-border text-text-muted hover:text-text-main"
              }`}
            >
              📍 {city}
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
                className="bg-card-bg border border-panel-border rounded-3xl p-5 shadow-sm hover:border-rose-500/40 hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  {/* Top Row: Logo + Name + Badges */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {lib.logo_url ? (
                        <img
                          src={lib.logo_url}
                          alt={lib.name}
                          className="w-12 h-12 rounded-2xl object-cover border border-panel-border shrink-0 bg-white"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-600 to-amber-500 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                          {lib.name.replace(/^the\s+/i, "").slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-black text-sm text-text-main truncate">
                            {lib.name}
                          </h3>
                          {isVerified && (
                            <span
                              title="Verified Active Library on KaroPadhai"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[9px] font-black uppercase border border-emerald-500/20 shrink-0"
                            >
                              ✓ Verified
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-muted truncate mt-0.5">
                          📍 {lib.city || "India"}
                        </p>
                      </div>
                    </div>

                    {minPrice && (
                      <div className="text-right shrink-0">
                        <span className="text-[10px] text-text-muted block font-semibold">From</span>
                        <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono">
                          ₹{minPrice}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Address (if set) */}
                  {lib.address && lib.address.trim() && (
                    <p className="text-[11px] text-text-muted line-clamp-2 leading-relaxed bg-background/60 rounded-xl px-3 py-2 border border-panel-border/60">
                      {lib.address}
                    </p>
                  )}

                  {/* Quick Facility & Shift Chips */}
                  <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
                    {totalSeats && (
                      <span className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                        🪑 {totalSeats} Seats
                      </span>
                    )}
                    {shifts.length > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                        ⏰ {shifts.length} Shift{shifts.length === 1 ? "" : "s"}
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-lg bg-neutral-500/10 text-text-muted border border-panel-border font-mono">
                      /l/{lib.slug}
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
                      className="flex-1 text-center px-3 py-2 rounded-xl bg-background border border-panel-border hover:bg-neutral-500/10 text-xs font-bold text-text-main transition"
                      title={`${lib.subdomain}.karopadhai.com`}
                    >
                      🌐 Website
                    </a>
                  ) : (
                    <Link
                      href={`/l/${encodeURIComponent(lib.slug)}/site`}
                      className="flex-1 text-center px-3 py-2 rounded-xl bg-background border border-panel-border hover:bg-neutral-500/10 text-xs font-bold text-text-main transition"
                    >
                      🌐 Website
                    </Link>
                  )}
                  <Link
                    href={`/l/${encodeURIComponent(lib.slug)}/join`}
                    className="flex-1 text-center px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition shadow-xs"
                  >
                    🪑 Book Seat
                  </Link>
                  <Link
                    href={`/l/${encodeURIComponent(lib.slug)}/student`}
                    title="Existing Student Digital Pass"
                    className="px-2.5 py-2 rounded-xl bg-background border border-panel-border hover:bg-neutral-500/10 text-xs font-bold text-text-muted hover:text-text-main transition"
                  >
                    🪪
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
