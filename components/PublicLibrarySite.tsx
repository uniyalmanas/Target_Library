"use client";

import { useEffect, useMemo, useState } from "react";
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
  previewMode?: boolean;
  forceMobile?: boolean;
}

const TEMPLATE_THEMES: Record<
  WebsiteTemplateId,
  {
    pageBg: string;
    heroBg: string;
    cardBg: string;
    border: string;
    heading: string;
    muted: string;
    badge: string;
    primaryBtn: string;
    secondaryBtn: string;
    accentText: string;
    highlightCard: string;
    trustBg: string;
  }
> = {
  modern_minimal: {
    pageBg: "bg-gradient-to-b from-indigo-50/70 via-white to-rose-50/50 text-slate-900",
    heroBg: "bg-gradient-to-br from-indigo-600 via-violet-600 to-rose-500 text-white",
    cardBg: "bg-white",
    border: "border-indigo-100",
    heading: "text-slate-900",
    muted: "text-slate-600",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    primaryBtn: "bg-indigo-600 hover:bg-indigo-500 text-white",
    secondaryBtn: "bg-white hover:bg-indigo-50 text-indigo-900 border border-indigo-200",
    accentText: "text-indigo-600",
    highlightCard: "bg-white/15 backdrop-blur-md border border-white/25 text-white",
    trustBg: "bg-indigo-950 text-white",
  },
  dark_focus: {
    pageBg: "bg-neutral-950 text-neutral-100",
    heroBg: "bg-gradient-to-br from-slate-900 via-indigo-950 to-purple-950 text-white",
    cardBg: "bg-neutral-900/95",
    border: "border-indigo-500/20",
    heading: "text-white",
    muted: "text-neutral-300",
    badge: "bg-indigo-500/20 text-indigo-200 border-indigo-400/30",
    primaryBtn: "bg-lime-400 hover:bg-lime-300 text-slate-950",
    secondaryBtn: "bg-neutral-900 hover:bg-neutral-800 text-white border border-neutral-700",
    accentText: "text-lime-400",
    highlightCard: "bg-white/10 backdrop-blur-md border border-white/20 text-white",
    trustBg: "bg-indigo-950/80 border-y border-indigo-500/20 text-white",
  },
  warm_classic: {
    pageBg: "bg-gradient-to-b from-amber-50 via-orange-50/30 to-white text-stone-900",
    heroBg: "bg-gradient-to-br from-orange-600 via-rose-600 to-amber-500 text-white",
    cardBg: "bg-white",
    border: "border-amber-200/80",
    heading: "text-stone-900",
    muted: "text-stone-600",
    badge: "bg-amber-100 text-amber-900 border-amber-300",
    primaryBtn: "bg-orange-600 hover:bg-orange-500 text-white",
    secondaryBtn: "bg-white hover:bg-amber-50 text-stone-900 border border-amber-200",
    accentText: "text-orange-600",
    highlightCard: "bg-black/20 backdrop-blur-md border border-white/25 text-white",
    trustBg: "bg-stone-900 text-amber-50",
  },
  emerald_campus: {
    pageBg: "bg-gradient-to-b from-emerald-50/70 via-white to-teal-50/40 text-slate-900",
    heroBg: "bg-gradient-to-br from-teal-700 via-emerald-600 to-cyan-600 text-white",
    cardBg: "bg-white",
    border: "border-emerald-200/80",
    heading: "text-slate-900",
    muted: "text-slate-600",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
    primaryBtn: "bg-emerald-600 hover:bg-emerald-500 text-white",
    secondaryBtn: "bg-white hover:bg-emerald-50 text-emerald-950 border border-emerald-200",
    accentText: "text-emerald-700",
    highlightCard: "bg-white/15 backdrop-blur-md border border-white/25 text-white",
    trustBg: "bg-teal-950 text-emerald-50",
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

function getAmenityIcon(label: string): string {
  const l = label.toLowerCase();
  if (l.includes("wi-fi") || l.includes("wifi") || l.includes("internet")) return "📶";
  if (l.includes("ac") || l.includes("air condition")) return "❄️";
  if (l.includes("power") || l.includes("backup") || l.includes("inverter")) return "⚡";
  if (l.includes("water") || l.includes("ro")) return "💧";
  if (l.includes("cctv") || l.includes("security") || l.includes("camera")) return "📹";
  if (l.includes("desk") || l.includes("chair") || l.includes("seat")) return "🪑";
  if (l.includes("locker")) return "🔐";
  if (l.includes("girl") || l.includes("women") || l.includes("female")) return "👩";
  if (l.includes("news") || l.includes("magazine") || l.includes("book")) return "📰";
  if (l.includes("24") || l.includes("open") || l.includes("hour")) return "🕒";
  if (l.includes("parking")) return "🅿️";
  if (l.includes("tea") || l.includes("coffee") || l.includes("canteen")) return "☕";
  return "✨";
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function PublicLibrarySite({
  library,
  totalSeats,
  shifts,
  config,
  previewMode = false,
  forceMobile = false,
}: PublicSiteProps) {
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [headlineIndex, setHeadlineIndex] = useState(0);
  const [calcShiftId, setCalcShiftId] = useState<string>(shifts[0]?.id || "full_day");
  const [calcMonths, setCalcMonths] = useState<number>(1);
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const templateId: WebsiteTemplateId =
    config.template_id && TEMPLATE_THEMES[config.template_id]
      ? config.template_id
      : "modern_minimal";
  const theme = TEMPLATE_THEMES[templateId];

  const rotatingHeadlines = useMemo(() => {
    const audience = config.target_students?.trim() || "Serious Exam Aspirants";
    const highlight = config.selling_point?.trim() || "Quiet AC Reading Hall";
    return [
      `${library.name}`,
      `${highlight} in ${library.city}`,
      `Built for ${audience}`,
    ];
  }, [library.name, library.city, config.target_students, config.selling_point]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = setInterval(() => {
      setHeadlineIndex((prev) => (prev + 1) % rotatingHeadlines.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [rotatingHeadlines.length]);

  const tagline =
    config.tagline?.trim() ||
    `${config.selling_point || "Peaceful AC Study Hall"} in ${library.city} designed for ${config.target_students || "UPSC, SSC, NEET & Competitive Exam Aspirants"}.`;

  const about =
    config.about?.trim() ||
    `${library.name} provides a calm, distraction-free environment with dedicated seats, high-speed Wi-Fi, ergonomic desks, and flexible shift timings tailored for serious students in ${library.city}.`;

  const timings = config.timings?.trim() || "Open Daily • 6:00 AM – 12:00 AM";
  const amenities =
    config.amenities && config.amenities.length > 0
      ? config.amenities
      : DEFAULT_AMENITIES;
  const photos = (config.photos || []).filter((p) => Boolean(p && p.trim()));
  const showPricing = config.show_shift_pricing !== false;

  const startingPrice = useMemo(() => {
    const prices = shifts
      .map((s) => Number(s.base_price || 0))
      .filter((n) => n > 0);
    return prices.length > 0 ? Math.min(...prices) : 600;
  }, [shifts]);

  const selectedCalcShift = shifts.find((s) => s.id === calcShiftId) || shifts[0];
  const calcMonthly = Number(selectedCalcShift?.base_price || startingPrice || 600);
  const calcTotal = calcMonthly * calcMonths;

  const mapQuery = [library.name, library.address, library.city, "India"]
    .filter(Boolean)
    .join(", ");
  const hasCoords = typeof config.latitude === "number" && typeof config.longitude === "number";
  const mapEmbedUrl = hasCoords
    ? `https://maps.google.com/maps?q=${config.latitude},${config.longitude}&z=16&output=embed`
    : `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed`;
  const directionsUrl =
    config.google_maps_url?.trim() ||
    (hasCoords
      ? `https://www.google.com/maps/search/?api=1&query=${config.latitude},${config.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`);

  const handleCheckDistance = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError("Location is not supported by your browser.");
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        if (hasCoords && config.latitude != null && config.longitude != null) {
          const km = haversineKm(
            pos.coords.latitude,
            pos.coords.longitude,
            config.latitude,
            config.longitude
          );
          setDistanceKm(Math.round(km * 10) / 10);
        } else {
          window.open(
            `https://www.google.com/maps/dir/?api=1&origin=${pos.coords.latitude},${pos.coords.longitude}&destination=${encodeURIComponent(mapQuery)}`,
            "_blank",
            "noopener,noreferrer"
          );
        }
      },
      () => {
        setGeoLoading(false);
        setGeoError("Location permission denied. Use Google Maps Directions below.");
      },
      { timeout: 8000 }
    );
  };

  const whatsappRaw = (config.whatsapp_number || library.phone || "").replace(/\D/g, "");
  const whatsappDigits = whatsappRaw.length === 10 ? `91${whatsappRaw}` : whatsappRaw;
  const waHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        `Hi ${library.name}, I saw your website and want to inquire about seat availability.`
      )}`
    : null;
  const telHref = library.phone ? `tel:${library.phone.replace(/\s+/g, "")}` : null;

  const defaultFaqItems = [
    {
      q: "Can I visit and see the study hall before joining?",
      a: `Yes! Visit ${library.name} during ${timings} for a free tour, or tap "Book Seat Online" to reserve a trial slot.`,
    },
    {
      q: "How do I book or reserve my seat?",
      a: `Click "${config.primary_cta?.trim() || "Book Seat Online"}", choose your preferred shift, and submit your admission request in 60 seconds—no app download needed.`,
    },
    {
      q: "What facilities are included in the monthly fee?",
      a: `Your seat includes ${amenities.slice(0, 5).join(", ")}, and access to your live digital Student Portal for receipts and renewal alerts.`,
    },
  ];
  const faqItems =
    config.faqs && config.faqs.length > 0
      ? config.faqs.filter((f) => f.q?.trim() && f.a?.trim())
      : defaultFaqItems;

  const testimonials = (config.testimonials || []).filter(
    (t) => t.name?.trim() && t.quote?.trim()
  );

  const customAccent =
    config.accent_color && /^#[0-9a-fA-F]{6}$/.test(config.accent_color)
      ? config.accent_color
      : null;
  const primaryBtnStyle = customAccent ? { backgroundColor: customAccent, color: "#ffffff" } : undefined;
  const usePhotoHero = config.hero_style === "photo" && photos.length > 0;
  const primaryCtaLabel = config.primary_cta?.trim() || "Book Seat Online →";

  return (
    <div
      className={`min-h-screen flex flex-col overflow-x-hidden ${
        previewMode ? "pb-20" : "pb-24 md:pb-0"
      } ${theme.pageBg}`}
    >
      {/* Sticky Public Header */}
      <header className={`border-b ${theme.border} backdrop-blur-md sticky top-0 z-30 ${theme.cardBg}`}>
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {library.logo_url ? (
              <img
                src={library.logo_url}
                alt={library.name}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover border border-black/10 shrink-0"
              />
            ) : (
              <div
                style={primaryBtnStyle}
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center font-black text-xs sm:text-sm shrink-0 shadow-xs ${theme.primaryBtn}`}
              >
                {library.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className={`font-extrabold text-sm sm:text-base truncate ${theme.heading}`}>
                {library.name}
              </div>
              <div className={`text-[11px] truncate ${theme.muted}`}>
                📍 {library.city} • {totalSeats} Seats
              </div>
            </div>
          </div>

          {!forceMobile && (
            <nav className="hidden md:flex items-center gap-5 text-xs font-semibold">
              <a href="#facilities" className={`${theme.muted} hover:opacity-80 transition`}>
                Facilities
              </a>
              {showPricing && shifts.length > 0 && (
                <a href="#plans" className={`${theme.muted} hover:opacity-80 transition`}>
                  Fees &amp; Calculator
                </a>
              )}
              {photos.length > 0 && (
                <a href="#gallery" className={`${theme.muted} hover:opacity-80 transition`}>
                  Gallery
                </a>
              )}
              <a href="#location" className={`${theme.muted} hover:opacity-80 transition`}>
                Location
              </a>
            </nav>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {!forceMobile && (
              <Link
                href={`/l/${encodeURIComponent(library.slug)}/student`}
                className={`hidden sm:inline-flex px-3.5 py-2 rounded-xl text-xs font-semibold transition ${theme.secondaryBtn}`}
              >
                🎓 Student Portal
              </Link>
            )}
            <Link
              href={`/l/${encodeURIComponent(library.slug)}/join`}
              style={primaryBtnStyle}
              className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition whitespace-nowrap ${theme.primaryBtn}`}
            >
              <span className={forceMobile ? "inline" : "sm:hidden"}>Book Seat →</span>
              {!forceMobile && <span className="hidden sm:inline">{primaryCtaLabel}</span>}
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle menu"
              className={`${forceMobile ? "inline-flex" : "md:hidden inline-flex"} w-9 h-9 rounded-xl items-center justify-center border ${theme.border} ${theme.heading} text-base font-bold cursor-pointer`}
            >
              {mobileMenuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className={`${forceMobile ? "block" : "md:hidden"} border-t ${theme.border} ${theme.cardBg} px-4 py-3 space-y-1.5 text-xs font-semibold shadow-lg`}>
            <a
              href="#facilities"
              onClick={() => setMobileMenuOpen(false)}
              className={`block py-2 px-3 rounded-xl ${theme.heading} hover:bg-black/5`}
            >
              ✨ Facilities &amp; About
            </a>
            {showPricing && shifts.length > 0 && (
              <a
                href="#plans"
                onClick={() => setMobileMenuOpen(false)}
                className={`block py-2 px-3 rounded-xl ${theme.heading} hover:bg-black/5`}
              >
                💳 Shifts &amp; Fee Calculator
              </a>
            )}
            {photos.length > 0 && (
              <a
                href="#gallery"
                onClick={() => setMobileMenuOpen(false)}
                className={`block py-2 px-3 rounded-xl ${theme.heading} hover:bg-black/5`}
              >
                📸 Photo Gallery
              </a>
            )}
            <a
              href="#location"
              onClick={() => setMobileMenuOpen(false)}
              className={`block py-2 px-3 rounded-xl ${theme.heading} hover:bg-black/5`}
            >
              📍 Map &amp; Directions
            </a>
            <div className="pt-2 mt-2 border-t border-black/5 grid grid-cols-2 gap-2">
              <Link
                href={`/l/${encodeURIComponent(library.slug)}/student`}
                className={`py-2.5 px-3 rounded-xl text-center font-bold ${theme.secondaryBtn}`}
              >
                🎓 Student Portal
              </Link>
              <Link
                href={`/l/${encodeURIComponent(library.slug)}`}
                className={`py-2.5 px-3 rounded-xl text-center font-bold ${theme.secondaryBtn}`}
              >
                🔐 Staff Login
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Colorful Gradient or Photo Hero */}
      <section className={`relative overflow-hidden ${theme.heroBg}`}>
        {usePhotoHero && (
          <>
            <img
              src={photos[0]}
              alt={library.name}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/70 to-slate-950/55" />
          </>
        )}
        <div
          className={`max-w-6xl mx-auto px-4 sm:px-6 ${
            forceMobile ? "py-9 grid-cols-1 gap-6" : "py-10 sm:py-16 grid-cols-1 lg:grid-cols-12 gap-8"
          } relative z-10 grid items-center`}
        >
          <div className={`${forceMobile ? "" : "lg:col-span-7"} space-y-4 sm:space-y-5`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold bg-white/20 backdrop-blur-sm text-white border border-white/25">
                ✓ Verified Study Library
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-black/25 text-white border border-white/15">
                🕒 {timings}
              </span>
            </div>

            <h1
              className={`${
                forceMobile ? "text-2xl" : "text-3xl sm:text-5xl"
              } font-black tracking-tight leading-[1.14] transition-all`}
            >
              {rotatingHeadlines[headlineIndex]}
            </h1>
            <p className={`${forceMobile ? "text-sm" : "text-sm sm:text-lg"} max-w-2xl leading-relaxed text-white/90`}>
              {tagline}
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
              <Link
                href={`/l/${encodeURIComponent(library.slug)}/join`}
                className="px-6 py-3.5 rounded-2xl text-sm font-extrabold bg-white text-slate-950 hover:bg-slate-100 shadow-lg transition active:scale-[0.98] text-center"
              >
                {primaryCtaLabel}
              </Link>
              <div className="grid grid-cols-2 sm:flex gap-2.5">
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-white shadow-md transition text-center flex items-center justify-center gap-1.5"
                  >
                    💬 WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCheckDistance}
                  disabled={geoLoading}
                  className={`${
                    waHref ? "" : "col-span-2"
                  } px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold bg-black/25 hover:bg-black/35 text-white border border-white/25 transition cursor-pointer text-center`}
                >
                  {geoLoading
                    ? "Locating..."
                    : distanceKm !== null
                    ? `📍 ${distanceKm} km away`
                    : "📍 Distance"}
                </button>
              </div>
            </div>
            {geoError && (
              <p className="text-xs text-amber-200 font-medium">{geoError}</p>
            )}
          </div>

          {/* Right Highlight Card */}
          <div className={forceMobile ? "" : "lg:col-span-5"}>
            <div className={`rounded-3xl p-5 sm:p-8 shadow-2xl space-y-4 sm:space-y-5 ${theme.highlightCard}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-white/90">
                  Instant Online Admission
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold shrink-0">
                  {totalSeats} Seats
                </span>
              </div>

              <div>
                <div className="text-xs text-white/80 font-medium">Plans starting from</div>
                <div className="text-3xl sm:text-4xl font-black tracking-tight mt-0.5">
                  ₹{Number.isFinite(startingPrice) ? startingPrice.toLocaleString("en-IN") : "600"}
                  <span className="text-sm font-semibold text-white/80"> / month</span>
                </div>
              </div>

              <div className="space-y-2 text-xs text-white/95 pt-1">
                <div className="flex items-center gap-2">
                  <span>✓</span> Peaceful, dedicated individual study desk
                </div>
                <div className="flex items-center gap-2">
                  <span>✓</span> {shifts.length} flexible shift options
                </div>
                <div className="flex items-center gap-2">
                  <span>✓</span> Live Student Portal &amp; digital fee receipts
                </div>
              </div>

              <Link
                href={`/l/${encodeURIComponent(library.slug)}/join`}
                className="w-full py-3 rounded-2xl bg-white text-slate-950 font-extrabold text-xs text-center block shadow-md hover:bg-slate-100 transition"
              >
                Reserve Your Seat Now →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Strip */}
      <section className={`py-5 px-4 ${theme.trustBg}`}>
        <div className={`max-w-6xl mx-auto grid ${forceMobile ? "grid-cols-2" : "grid-cols-2 md:grid-cols-4"} gap-4 text-center`}>
          <div>
            <div className="text-xl sm:text-2xl font-black">{totalSeats}+</div>
            <div className="text-[11px] opacity-80">Study Seats</div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black">{shifts.length} Shifts</div>
            <div className="text-[11px] opacity-80">Flexible Timings</div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black">
              ₹{Number.isFinite(startingPrice) ? startingPrice : 600}
            </div>
            <div className="text-[11px] opacity-80">Starting Monthly Fee</div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black">100%</div>
            <div className="text-[11px] opacity-80 truncate px-1">
              {config.target_students || "Exam-Focused Quiet Zone"}
            </div>
          </div>
        </div>
      </section>

      <main className={`max-w-6xl mx-auto px-4 sm:px-6 ${forceMobile ? "py-8 space-y-10" : "py-10 sm:py-12 space-y-12 sm:space-y-14"} flex-1 w-full`}>
        {/* Photo Gallery */}
        {photos.length > 0 && (
          <section id="gallery" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className={`text-lg sm:text-2xl font-black ${theme.heading}`}>
                Inside {library.name}
              </h2>
              <span className={`text-[11px] sm:text-xs ${theme.muted}`}>Tap photo to zoom</span>
            </div>
            <div className={`grid ${forceMobile ? "grid-cols-2 gap-2.5" : "grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4"}`}>
              {photos.slice(0, 8).map((src, idx) => (
                <button
                  type="button"
                  key={`${src.slice(0, 32)}-${idx}`}
                  onClick={() => setLightboxPhoto(src)}
                  className={`group rounded-2xl overflow-hidden border ${theme.border} ${theme.cardBg} aspect-video shadow-sm cursor-pointer`}
                >
                  <img
                    src={src}
                    alt={`${library.name} study hall photo ${idx + 1}`}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* About & Amenities */}
        <section id="facilities" className={`grid grid-cols-1 ${forceMobile ? "" : "md:grid-cols-5"} gap-5 sm:gap-6`}>
          <div className={`${forceMobile ? "" : "md:col-span-3"} rounded-3xl border ${theme.border} ${theme.cardBg} p-5 sm:p-8 shadow-sm space-y-3`}>
            <h2 className={`text-lg sm:text-xl font-black ${theme.heading}`}>
              Why Study at {library.name}?
            </h2>
            <p className={`text-sm sm:text-base leading-relaxed whitespace-pre-line ${theme.muted}`}>
              {about}
            </p>
            {config.landmark && (
              <p className={`text-xs font-bold pt-2 ${theme.accentText}`}>
                📌 Landmark: {config.landmark}
              </p>
            )}
          </div>

          <div className={`${forceMobile ? "" : "md:col-span-2"} rounded-3xl border ${theme.border} ${theme.cardBg} p-5 sm:p-8 shadow-sm space-y-4`}>
            <h2 className={`text-lg sm:text-xl font-black ${theme.heading}`}>
              Facilities &amp; Amenities
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {amenities.map((item) => (
                <span
                  key={item}
                  className={`px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 ${theme.badge}`}
                >
                  <span className="shrink-0">{getAmenityIcon(item)}</span>
                  <span className="truncate">{item}</span>
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Shift Plans + Interactive Fee Calculator */}
        {showPricing && shifts.length > 0 && (
          <section id="plans" className="space-y-6">
            <div className={`flex flex-col ${forceMobile ? "" : "lg:flex-row lg:items-end"} justify-between gap-4`}>
              <div>
                <h2 className={`text-lg sm:text-2xl font-black ${theme.heading}`}>
                  Shift Timings &amp; Monthly Plans
                </h2>
                <p className={`text-xs mt-0.5 ${theme.muted}`}>
                  Pick a shift below or calculate your multi-month fee instantly.
                </p>
              </div>

              {/* Interactive Fee Calculator */}
              <div className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-3.5 shadow-sm flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold ${theme.heading}`}>🧮 Fee Calculator</span>
                  <span className={`text-sm font-black sm:hidden ${theme.accentText}`}>
                    ₹{calcTotal.toLocaleString("en-IN")}
                  </span>
                </div>
                <select
                  value={calcShiftId}
                  onChange={(e) => setCalcShiftId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-semibold"
                >
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (₹{s.base_price}/mo)
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-4 sm:flex items-center gap-1">
                  {[1, 3, 6, 12].map((m) => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => setCalcMonths(m)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        calcMonths === m
                          ? theme.primaryBtn
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
                <span className={`hidden sm:inline text-sm font-black ${theme.accentText}`}>
                  Total: ₹{calcTotal.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            <div className={`grid grid-cols-1 ${forceMobile ? "" : "sm:grid-cols-2 lg:grid-cols-4"} gap-4`}>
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
                      style={primaryBtnStyle}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold text-center block transition ${theme.primaryBtn}`}
                    >
                      Join This Shift →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Geolocation & Embedded Map */}
        <section
          id="location"
          className={`rounded-3xl border ${theme.border} ${theme.cardBg} p-5 sm:p-8 shadow-sm grid grid-cols-1 ${
            forceMobile ? "" : "lg:grid-cols-12"
          } gap-6 items-center`}
        >
          <div className={`${forceMobile ? "" : "lg:col-span-5"} space-y-4`}>
            <h2 className={`text-lg sm:text-xl font-black ${theme.heading}`}>
              Location &amp; Directions
            </h2>
            <p className={`text-sm ${theme.muted}`}>
              📍 {library.address || `${library.city}, India`}
            </p>
            {config.landmark && (
              <p className={`text-xs font-semibold ${theme.accentText}`}>
                Nearby Landmark: {config.landmark}
              </p>
            )}
            {library.phone && (
              <p className={`text-sm font-bold ${theme.heading}`}>
                📞 {library.phone}
              </p>
            )}
            {distanceKm !== null && (
              <div className={`inline-block px-3 py-1.5 rounded-xl text-xs font-bold border ${theme.badge}`}>
                📍 Approx. {distanceKm} km from your current location
              </div>
            )}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 pt-1">
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={primaryBtnStyle}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition text-center ${theme.primaryBtn}`}
              >
                🗺️ Google Maps
              </a>
              <button
                type="button"
                onClick={handleCheckDistance}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer text-center ${theme.secondaryBtn}`}
              >
                📍 My Distance
              </button>
            </div>
          </div>

          <div className={forceMobile ? "" : "lg:col-span-7"}>
            <div className={`rounded-2xl overflow-hidden border ${theme.border} h-56 sm:h-72 bg-slate-100`}>
              <iframe
                title={`${library.name} map`}
                src={mapEmbedUrl}
                loading="lazy"
                className="w-full h-full border-0"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </section>

        {/* Student Testimonials / Toppers */}
        {testimonials.length > 0 && (
          <section className="space-y-4">
            <h2 className={`text-lg sm:text-2xl font-black ${theme.heading}`}>
              Student Stories &amp; Results
            </h2>
            <div className={`grid grid-cols-1 ${forceMobile ? "" : "md:grid-cols-3"} gap-4`}>
              {testimonials.map((t, idx) => (
                <div
                  key={`${t.name}-${idx}`}
                  className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-5 shadow-sm flex flex-col justify-between gap-3`}
                >
                  <div className="text-amber-400 text-xs">★★★★★</div>
                  <p className={`text-xs sm:text-sm italic leading-relaxed ${theme.muted}`}>
                    &ldquo;{t.quote}&rdquo;
                  </p>
                  <div className="pt-2 border-t border-black/5 dark:border-white/5 flex items-center justify-between gap-2">
                    <span className={`font-extrabold text-xs ${theme.heading}`}>{t.name}</span>
                    {t.exam && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${theme.badge}`}>
                        {t.exam}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* FAQ Accordion */}
        <section className="space-y-4">
          <h2 className={`text-lg sm:text-xl font-black ${theme.heading}`}>Frequently Asked Questions</h2>
          <div className="space-y-2.5">
            {faqItems.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className={`rounded-2xl border ${theme.border} ${theme.cardBg} overflow-hidden`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-4 sm:px-5 py-3.5 sm:py-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className={`font-bold text-xs sm:text-sm ${theme.heading}`}>{item.q}</span>
                    <span className={`text-xs font-black shrink-0 ${theme.accentText}`}>
                      {isOpen ? "−" : "+"}
                    </span>
                  </button>
                  {isOpen && (
                    <div className={`px-4 sm:px-5 pb-4 text-xs sm:text-sm leading-relaxed ${theme.muted}`}>
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Clean Public Footer */}
      <footer className={`border-t ${theme.border} py-6 px-4 text-xs ${theme.muted}`}>
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center">
          <div>
            © {new Date().getFullYear()} {library.name} • Powered by{" "}
            <Link href="/" className={`font-bold ${theme.accentText} hover:underline`}>
              LibraryOS
            </Link>
          </div>
          <div className="flex items-center gap-4">
            <Link href={`/l/${encodeURIComponent(library.slug)}/student`} className="hover:underline">
              Student Portal
            </Link>
            <Link href={`/l/${encodeURIComponent(library.slug)}`} className="hover:underline">
              Staff Login
            </Link>
          </div>
        </div>
      </footer>

      {/* Sticky Mobile Action Bar (44px+ tap targets) */}
      <div
        className={`${
          previewMode
            ? forceMobile
              ? "sticky bottom-0 inset-x-0 z-30"
              : "hidden"
            : forceMobile
            ? "fixed bottom-0 inset-x-0 z-40"
            : "md:hidden fixed bottom-0 inset-x-0 z-40"
        } bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md border-t border-slate-200 dark:border-neutral-800 px-3 py-2 flex items-center gap-2 shadow-lg`}
      >
        {telHref && (
          <a
            href={telHref}
            className="flex-1 min-h-[44px] rounded-xl bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-1"
          >
            📞 Call
          </a>
        )}
        {waHref && (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-1"
          >
            💬 WhatsApp
          </a>
        )}
        <Link
          href={`/l/${encodeURIComponent(library.slug)}/join`}
          style={primaryBtnStyle}
          className={`flex-[1.3] min-h-[44px] rounded-xl font-extrabold text-xs flex items-center justify-center ${theme.primaryBtn}`}
        >
          🪑 Book Seat
        </Link>
      </div>

      {/* Lightbox Modal for Photos */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Close photo"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-lg flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
          <img
            src={lightboxPhoto}
            alt="Library preview"
            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
