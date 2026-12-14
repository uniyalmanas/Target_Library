"use client";

import { useState } from "react";
import Link from "next/link";
import { ShiftConfig, WebsiteConfig, WebsiteTemplateId } from "@/lib/types";
import { formatShiftTiming } from "@/lib/shifts";

export interface PublicSiteProps {
  library: {
    name: string;
    slug: string;
    city: string;
    address: string | null;
    phone: string | null;
    logo_url: string | null;
  };
  totalSeats: number;
  shifts: ShiftConfig[];
  config: WebsiteConfig;
}

const TEMPLATE_THEMES: Record<
  WebsiteTemplateId,
  {
    pageBg: string;
    heroGlow: string;
    cardBg: string;
    border: string;
    heading: string;
    muted: string;
    badge: string;
    primaryBtn: string;
    secondaryBtn: string;
    accentText: string;
    highlightCard: string;
  }
> = {
  modern_minimal: {
    pageBg: "bg-slate-50 text-slate-900",
    heroGlow: "from-rose-500/10 via-amber-500/5 to-transparent",
    cardBg: "bg-white",
    border: "border-slate-200/90",
    heading: "text-slate-900",
    muted: "text-slate-600",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    primaryBtn: "bg-rose-600 hover:bg-rose-500 text-white",
    secondaryBtn: "bg-white hover:bg-slate-100 text-slate-800 border border-slate-200",
    accentText: "text-rose-600",
    highlightCard: "bg-gradient-to-br from-rose-600 to-amber-500 text-white",
  },
  dark_focus: {
    pageBg: "bg-neutral-950 text-neutral-100",
    heroGlow: "from-indigo-500/15 via-purple-500/5 to-transparent",
    cardBg: "bg-neutral-900/90",
    border: "border-neutral-800",
    heading: "text-white",
    muted: "text-neutral-400",
    badge: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    primaryBtn: "bg-indigo-600 hover:bg-indigo-500 text-white",
    secondaryBtn: "bg-neutral-900 hover:bg-neutral-800 text-neutral-100 border border-neutral-700",
    accentText: "text-indigo-400",
    highlightCard: "bg-gradient-to-br from-indigo-600 to-purple-700 text-white",
  },
  warm_classic: {
    pageBg: "bg-amber-50/40 text-stone-900",
    heroGlow: "from-amber-500/15 via-orange-500/5 to-transparent",
    cardBg: "bg-white",
    border: "border-amber-200/80",
    heading: "text-stone-900",
    muted: "text-stone-600",
    badge: "bg-amber-100/80 text-amber-800 border-amber-300",
    primaryBtn: "bg-amber-700 hover:bg-amber-600 text-white",
    secondaryBtn: "bg-white hover:bg-amber-50 text-stone-800 border border-amber-200",
    accentText: "text-amber-700",
    highlightCard: "bg-gradient-to-br from-amber-700 to-orange-600 text-white",
  },
  emerald_campus: {
    pageBg: "bg-emerald-950/[0.03] text-slate-900",
    heroGlow: "from-emerald-500/15 via-teal-500/5 to-transparent",
    cardBg: "bg-white",
    border: "border-emerald-200/80",
    heading: "text-slate-900",
    muted: "text-slate-600",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    primaryBtn: "bg-emerald-600 hover:bg-emerald-500 text-white",
    secondaryBtn: "bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-200",
    accentText: "text-emerald-600",
    highlightCard: "bg-gradient-to-br from-emerald-600 to-teal-600 text-white",
  },
};

const DEFAULT_AMENITIES = [
  "High-Speed Wi-Fi",
  "Air Conditioned",
  "Power Backup",
  "RO Drinking Water",
  "CCTV Security",
  "Ergonomic Desks",
];

export default function PublicLibrarySite({
  library,
  totalSeats,
  shifts,
  config,
}: PublicSiteProps) {
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  const templateId: WebsiteTemplateId =
    config.template_id && TEMPLATE_THEMES[config.template_id]
      ? config.template_id
      : "modern_minimal";
  const theme = TEMPLATE_THEMES[templateId];

  const tagline =
    config.tagline?.trim() ||
    `Focused Self-Study Library & Reading Hall in ${library.city}`;
  const about =
    config.about?.trim() ||
    `${library.name} provides a peaceful, distraction-free study environment with dedicated seating, comfortable lighting, and flexible shift plans for competitive exam aspirants and college students.`;
  const timings = config.timings?.trim() || "Open Daily • 6:00 AM – 12:00 AM";
  const amenities =
    config.amenities && config.amenities.length > 0
      ? config.amenities
      : DEFAULT_AMENITIES;
  const photos = (config.photos || []).filter((p) => p && p.trim().length > 0);
  const showPricing = config.show_shift_pricing !== false;

  const startingPrice =
    shifts.length > 0
      ? Math.min(...shifts.map((s) => Number(s.base_price || 0)).filter((p) => p > 0))
      : 600;

  const rawWaPhone = (config.whatsapp_number || library.phone || "").replace(/\D/g, "");
  const waHref = rawWaPhone
    ? `https://wa.me/91${rawWaPhone.slice(-10)}?text=${encodeURIComponent(
        `Hi ${library.name}, I would like to know about seat availability and admission.`
      )}`
    : null;

  return (
    <div className={`min-h-screen flex flex-col ${theme.pageBg}`}>
      {/* Clean Public Header */}
      <header className={`border-b ${theme.border} backdrop-blur-md sticky top-0 z-30 ${theme.cardBg}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {library.logo_url ? (
              <img
                src={library.logo_url}
                alt={library.name}
                className="w-10 h-10 rounded-xl object-cover border border-black/10 shrink-0"
              />
            ) : (
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 shadow-xs ${theme.primaryBtn}`}
              >
                {library.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className={`font-extrabold text-sm sm:text-base truncate ${theme.heading}`}>
                {library.name}
              </div>
              <div className={`text-[11px] truncate ${theme.muted}`}>
                📍 {library.city} • {totalSeats} Study Seats
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-5 text-xs font-semibold">
            <a href="#about" className={`${theme.muted} hover:opacity-80 transition`}>
              Facilities
            </a>
            {showPricing && shifts.length > 0 && (
              <a href="#plans" className={`${theme.muted} hover:opacity-80 transition`}>
                Shift Plans
              </a>
            )}
            <a href="#contact" className={`${theme.muted} hover:opacity-80 transition`}>
              Location
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/l/${encodeURIComponent(library.slug)}/student`}
              className={`hidden sm:inline-flex px-3 py-1.5 rounded-xl text-xs font-semibold transition ${theme.secondaryBtn}`}
            >
              🎓 Student Portal
            </Link>
            <Link
              href={`/l/${encodeURIComponent(library.slug)}/join`}
              className={`px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition ${theme.primaryBtn}`}
            >
              Book Seat →
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section with Split Info Card */}
      <section className={`relative overflow-hidden border-b ${theme.border}`}>
        <div className={`absolute inset-0 bg-gradient-to-b ${theme.heroGlow} pointer-events-none`} />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${theme.badge}`}>
                ✓ Verified Study Library
              </span>
              <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${theme.badge}`}>
                🕒 {timings}
              </span>
            </div>

            <h1 className={`text-3xl sm:text-5xl font-black tracking-tight leading-[1.12] ${theme.heading}`}>
              {library.name}
            </h1>
            <p className={`text-base sm:text-lg max-w-2xl leading-relaxed ${theme.muted}`}>
              {tagline}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={`/l/${encodeURIComponent(library.slug)}/join`}
                className={`px-6 py-3.5 rounded-2xl text-sm font-extrabold shadow-md transition active:scale-[0.98] ${theme.primaryBtn}`}
              >
                Apply / Book Seat Online →
              </Link>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`px-5 py-3.5 rounded-2xl text-sm font-bold transition ${theme.secondaryBtn}`}
                >
                  💬 WhatsApp Inquiry
                </a>
              )}
              {config.google_maps_url && (
                <a
                  href={config.google_maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`px-5 py-3.5 rounded-2xl text-sm font-bold transition ${theme.secondaryBtn}`}
                >
                  🗺️ Get Directions
                </a>
              )}
            </div>
          </div>

          {/* Right Highlight Card */}
          <div className="lg:col-span-5">
            <div className={`rounded-3xl p-6 sm:p-8 shadow-xl space-y-5 ${theme.highlightCard}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-white/85">
                  Instant Online Admission
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold">
                  {totalSeats} Seats
                </span>
              </div>

              <div>
                <div className="text-xs text-white/80 font-medium">Plans starting from</div>
                <div className="text-4xl font-black tracking-tight mt-0.5">
                  ₹{Number.isFinite(startingPrice) ? startingPrice.toLocaleString("en-IN") : "600"}
                  <span className="text-sm font-semibold text-white/80"> / month</span>
                </div>
              </div>

              <div className="space-y-2 text-xs text-white/90 pt-1">
                <div className="flex items-center gap-2">
                  <span>✓</span> Peaceful, dedicated individual study desk
                </div>
                <div className="flex items-center gap-2">
                  <span>✓</span> Flexible Morning, Evening & Full-Day shifts
                </div>
                <div className="flex items-center gap-2">
                  <span>✓</span> Instant digital fee receipt & student portal
                </div>
              </div>

              <Link
                href={`/l/${encodeURIComponent(library.slug)}/join`}
                className="w-full py-3 rounded-2xl bg-white text-slate-900 font-extrabold text-xs text-center block shadow-md hover:bg-slate-100 transition"
              >
                Reserve Your Seat Now →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-14 flex-1 w-full">
        {/* Photo Gallery */}
        {photos.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className={`text-xl sm:text-2xl font-black ${theme.heading}`}>
                Inside {library.name}
              </h2>
              <span className={`text-xs ${theme.muted}`}>Click any photo to enlarge</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {photos.map((src, idx) => (
                <button
                  type="button"
                  key={`${src.slice(0, 32)}-${idx}`}
                  onClick={() => setLightboxPhoto(src)}
                  className={`group rounded-2xl overflow-hidden border ${theme.border} ${theme.cardBg} aspect-video shadow-sm cursor-pointer`}
                >
                  <img
                    src={src}
                    alt={`${library.name} photo ${idx + 1}`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* About & Amenities */}
        <section id="about" className="grid grid-cols-1 md:grid-cols-5 gap-6">
          <div className={`md:col-span-3 rounded-3xl border ${theme.border} ${theme.cardBg} p-6 sm:p-8 shadow-sm space-y-3`}>
            <h2 className={`text-lg sm:text-xl font-black ${theme.heading}`}>
              Why Study at {library.name}?
            </h2>
            <p className={`text-sm sm:text-base leading-relaxed whitespace-pre-line ${theme.muted}`}>
              {about}
            </p>
          </div>

          <div className={`md:col-span-2 rounded-3xl border ${theme.border} ${theme.cardBg} p-6 sm:p-8 shadow-sm space-y-4`}>
            <h2 className={`text-lg sm:text-xl font-black ${theme.heading}`}>
              Facilities & Amenities
            </h2>
            <div className="flex flex-wrap gap-2">
              {amenities.map((item) => (
                <span
                  key={item}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${theme.badge}`}
                >
                  ✓ {item}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Shift Plans & Pricing */}
        {showPricing && shifts.length > 0 && (
          <section id="plans" className="space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className={`text-xl sm:text-2xl font-black ${theme.heading}`}>
                  Shift Timings & Monthly Plans
                </h2>
                <p className={`text-xs mt-0.5 ${theme.muted}`}>
                  Choose a shift that fits your daily study schedule.
                </p>
              </div>
              <Link
                href={`/l/${encodeURIComponent(library.slug)}/join`}
                className={`text-xs font-bold ${theme.accentText} hover:underline`}
              >
                Apply online →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {shifts.map((shift) => (
                <div
                  key={shift.id}
                  className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-5 shadow-sm flex flex-col justify-between gap-4 hover:shadow-md transition`}
                >
                  <div>
                    <div className={`font-extrabold text-sm ${theme.heading}`}>{shift.name}</div>
                    <div className={`text-xs mt-1 ${theme.muted}`}>
                      🕒 {formatShiftTiming(shift)}
                    </div>
                  </div>
                  <div className="space-y-3 pt-3 border-t border-black/5 dark:border-white/5">
                    <div className="flex items-baseline justify-between">
                      <span className={`text-2xl font-black ${theme.heading}`}>
                        ₹{Number(shift.base_price || 0).toLocaleString("en-IN")}
                      </span>
                      <span className={`text-[11px] font-medium ${theme.muted}`}>/ month</span>
                    </div>
                    <Link
                      href={`/l/${encodeURIComponent(library.slug)}/join`}
                      className={`w-full py-2 rounded-xl text-xs font-bold text-center block transition ${theme.secondaryBtn}`}
                    >
                      Join This Shift →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Location & Contact Card */}
        <section id="contact" className={`rounded-3xl border ${theme.border} ${theme.cardBg} p-6 sm:p-8 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6`}>
          <div className="space-y-2">
            <h2 className={`text-lg sm:text-xl font-black ${theme.heading}`}>
              Visit {library.name}
            </h2>
            <p className={`text-sm ${theme.muted}`}>
              📍 {library.address || `${library.city}, India`}
            </p>
            {library.phone && (
              <p className={`text-sm font-semibold ${theme.heading}`}>
                📞 {library.phone}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition ${theme.primaryBtn}`}
              >
                💬 Chat on WhatsApp
              </a>
            )}
            {config.google_maps_url && (
              <a
                href={config.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition ${theme.secondaryBtn}`}
              >
                🗺️ Open in Google Maps
              </a>
            )}
          </div>
        </section>
      </main>

      {/* Clean Public Footer */}
      <footer className={`border-t ${theme.border} py-6 px-4 text-xs ${theme.muted}`}>
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>
            © {new Date().getFullYear()} {library.name} • Powered by{" "}
            <Link href="/" className={`font-bold ${theme.accentText} hover:underline`}>
              LibraryOS
            </Link>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href={`/l/${encodeURIComponent(library.slug)}/student`}
              className="hover:underline"
            >
              Student Portal
            </Link>
            <Link
              href={`/l/${encodeURIComponent(library.slug)}`}
              className="hover:underline"
            >
              Staff Login
            </Link>
          </div>
        </div>
      </footer>

      {/* Lightbox Modal for Photos */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <img
            src={lightboxPhoto}
            alt="Library preview"
            className="max-w-full max-h-[88vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
