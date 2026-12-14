"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import Link from "next/link";

interface DirectoryLibrary {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  logo_url?: string | null;
}

export default function LibraryDirectorySection() {
  const [search, setSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState<string>("all");
  const [locating, setLocating] = useState(false);
  const [detectedCity, setDetectedCity] = useState<string | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const { data, isLoading } = useSWR<{ libraries?: DirectoryLibrary[] }>(
    "/api/libraries?all=true"
  );

  const libraries = useMemo(() => {
    const raw = data?.libraries || [];
    return raw.filter(
      (lib) =>
        lib.slug &&
        lib.slug !== "demo-library" &&
        lib.slug !== "platform-config" &&
        !lib.slug.startsWith("sys-")
    );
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
      if (selectedCity !== "all" && city.toLowerCase() !== selectedCity.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        lib.name.toLowerCase().includes(q) ||
        city.toLowerCase().includes(q) ||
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
        <div className="text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
          Student Discovery Portal
        </div>
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
          Find a Study Library Near You
        </h2>
        <p className="text-xs sm:text-sm text-text-muted">
          Browse verified study libraries on LibraryOS, inspect facilities & shift plans, and book your seat online.
        </p>
      </div>

      {/* Search & City Filter */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card-bg border border-panel-border rounded-2xl p-3.5 shadow-sm">
        <div className="relative w-full sm:w-80">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">
            🔍
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by library name or city..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-background border border-panel-border text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((lib) => (
            <div
              key={lib.id || lib.slug}
              className="bg-card-bg border border-panel-border rounded-2xl p-5 shadow-sm hover:border-rose-500/40 transition flex flex-col justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                {lib.logo_url ? (
                  <img
                    src={lib.logo_url}
                    alt={lib.name}
                    className="w-11 h-11 rounded-xl object-cover border border-panel-border shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-rose-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                    {lib.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm text-text-main truncate">{lib.name}</h3>
                  <p className="text-xs text-text-muted truncate">
                    📍 {lib.city || "India"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-panel-border">
                <Link
                  href={`/l/${encodeURIComponent(lib.slug)}/site`}
                  className="flex-1 text-center px-3 py-2 rounded-xl bg-background border border-panel-border hover:bg-neutral-500/10 text-xs font-bold text-text-main transition"
                >
                  🌐 View Website
                </Link>
                <Link
                  href={`/l/${encodeURIComponent(lib.slug)}/join`}
                  className="flex-1 text-center px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition"
                >
                  🪑 Book Seat
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
