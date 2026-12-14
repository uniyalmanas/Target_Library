"use client";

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
    cardBg: string;
    border: string;
    heading: string;
    muted: string;
    badge: string;
    primaryBtn: string;
    secondaryBtn: string;
    accentText: string;
  }
> = {
  modern_minimal: {
    pageBg: "bg-slate-50 text-slate-900",
    cardBg: "bg-white",
    border: "border-slate-200",
    heading: "text-slate-900",
    muted: "text-slate-600",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    primaryBtn: "bg-rose-600 hover:bg-rose-500 text-white",
    secondaryBtn: "bg-white hover:bg-slate-100 text-slate-800 border border-slate-200",
    accentText: "text-rose-600",
  },
  dark_focus: {
    pageBg: "bg-neutral-950 text-neutral-100",
    cardBg: "bg-neutral-900/90",
    border: "border-neutral-800",
    heading: "text-white",
    muted: "text-neutral-400",
    badge: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    primaryBtn: "bg-indigo-600 hover:bg-indigo-500 text-white",
    secondaryBtn: "bg-neutral-900 hover:bg-neutral-800 text-neutral-100 border border-neutral-700",
    accentText: "text-indigo-400",
  },
  warm_classic: {
    pageBg: "bg-amber-50/50 text-stone-900",
    cardBg: "bg-white",
    border: "border-amber-200/80",
    heading: "text-stone-900",
    muted: "text-stone-600",
    badge: "bg-amber-100/80 text-amber-800 border-amber-300",
    primaryBtn: "bg-amber-700 hover:bg-amber-600 text-white",
    secondaryBtn: "bg-white hover:bg-amber-50 text-stone-800 border border-amber-200",
    accentText: "text-amber-700",
  },
  emerald_campus: {
    pageBg: "bg-emerald-950/[0.03] text-slate-900",
    cardBg: "bg-white",
    border: "border-emerald-200/70",
    heading: "text-slate-900",
    muted: "text-slate-600",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    primaryBtn: "bg-emerald-600 hover:bg-emerald-500 text-white",
    secondaryBtn: "bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-200",
    accentText: "text-emerald-600",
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

  const rawWaPhone = (config.whatsapp_number || library.phone || "").replace(/\D/g, "");
  const waHref = rawWaPhone
    ? `https://wa.me/91${rawWaPhone.slice(-10)}?text=${encodeURIComponent(
        `Hi ${library.name}, I would like to know about seat availability and admission.`
      )}`
    : null;

  return (
    <div className={`min-h-screen ${theme.pageBg}`}>
      {/* Top Bar */}
      <header className={`border-b ${theme.border} backdrop-blur-md sticky top-0 z-30 ${theme.cardBg}`}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {library.logo_url ? (
              <img
                src={library.logo_url}
                alt={library.name}
                className="w-9 h-9 rounded-xl object-cover border border-black/10 shrink-0"
              />
            ) : (
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${theme.primaryBtn}`}
              >
                {library.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className={`font-extrabold text-sm sm:text-base truncate ${theme.heading}`}>
                {library.name}
              </div>
              <div className={`text-[11px] truncate ${theme.muted}`}>
                {library.city} • {totalSeats} Seats
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/l/${encodeURIComponent(library.slug)}`}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${theme.secondaryBtn}`}
            >
              Staff Desk
            </Link>
            <Link
              href={`/l/${encodeURIComponent(library.slug)}/join`}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-sm transition ${theme.primaryBtn}`}
            >
              Join Now →
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
        <section className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-3 py-1 rounded-full text-xs font-bold border ${theme.badge}`}>
              📍 {library.city}
            </span>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${theme.badge}`}>
              🕒 {timings}
            </span>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${theme.badge}`}>
              🪑 {totalSeats} Study Seats
            </span>
          </div>

          <h1 className={`text-3xl sm:text-5xl font-black tracking-tight leading-tight ${theme.heading}`}>
            {library.name}
          </h1>
          <p className={`text-base sm:text-xl max-w-2xl leading-relaxed ${theme.muted}`}>
            {tagline}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href={`/l/${encodeURIComponent(library.slug)}/join`}
              className={`px-6 py-3 rounded-2xl text-sm font-bold shadow-md transition ${theme.primaryBtn}`}
            >
              Apply / Book Seat Online →
            </Link>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`px-5 py-3 rounded-2xl text-sm font-semibold transition ${theme.secondaryBtn}`}
              >
                💬 WhatsApp Inquiry
              </a>
            )}
            <Link
              href={`/l/${encodeURIComponent(library.slug)}/student`}
              className={`px-5 py-3 rounded-2xl text-sm font-semibold transition ${theme.secondaryBtn}`}
            >
              🎓 Student Portal
            </Link>
            {config.google_maps_url && (
              <a
                href={config.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className={`px-5 py-3 rounded-2xl text-sm font-semibold transition ${theme.secondaryBtn}`}
              >
                🗺️ Directions
              </a>
            )}
          </div>
        </section>

        {/* Photo Gallery */}
        {photos.length > 0 && (
          <section className="space-y-4">
            <h2 className={`text-xl font-extrabold ${theme.heading}`}>Inside Our Library</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {photos.map((src, idx) => (
                <div
                  key={`${src.slice(0, 32)}-${idx}`}
                  className={`rounded-2xl overflow-hidden border ${theme.border} ${theme.cardBg} aspect-video shadow-sm`}
                >
                  <img
                    src={src}
                    alt={`${library.name} photo ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* About & Amenities */}
        <section className="grid grid-cols-1 md:grid-cols-5 gap-6">
          <div className={`md:col-span-3 rounded-3xl border ${theme.border} ${theme.cardBg} p-6 sm:p-8 shadow-sm space-y-3`}>
            <h2 className={`text-lg font-extrabold ${theme.heading}`}>About {library.name}</h2>
            <p className={`text-sm sm:text-base leading-relaxed whitespace-pre-line ${theme.muted}`}>
              {about}
            </p>
            {library.address && (
              <p className={`text-xs pt-2 font-medium ${theme.muted}`}>
                📍 <span className={theme.heading}>{library.address}</span>
              </p>
            )}
          </div>

          <div className={`md:col-span-2 rounded-3xl border ${theme.border} ${theme.cardBg} p-6 sm:p-8 shadow-sm space-y-4`}>
            <h2 className={`text-lg font-extrabold ${theme.heading}`}>Facilities & Amenities</h2>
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
          <section className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className={`text-xl font-extrabold ${theme.heading}`}>Shift Timings & Monthly Plans</h2>
              <Link
                href={`/l/${encodeURIComponent(library.slug)}/join`}
                className={`text-xs font-bold ${theme.accentText} hover:underline`}
              >
                Book a shift →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {shifts.map((shift) => (
                <div
                  key={shift.id}
                  className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-5 shadow-sm flex flex-col justify-between gap-3`}
                >
                  <div>
                    <div className={`font-bold text-sm ${theme.heading}`}>{shift.name}</div>
                    <div className={`text-xs mt-1 ${theme.muted}`}>
                      {formatShiftTiming(shift)}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-black/5 dark:border-white/5 flex items-baseline justify-between">
                    <span className={`text-2xl font-black ${theme.heading}`}>
                      ₹{Number(shift.base_price || 0).toLocaleString("en-IN")}
                    </span>
                    <span className={`text-[11px] font-medium ${theme.muted}`}>/ month</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className={`border-t ${theme.border} py-6 text-center text-xs ${theme.muted}`}>
        © {new Date().getFullYear()} {library.name} • Powered by{" "}
        <Link href="/" className={`font-bold ${theme.accentText} hover:underline`}>
          LibraryOS
        </Link>
      </footer>
    </div>
  );
}
