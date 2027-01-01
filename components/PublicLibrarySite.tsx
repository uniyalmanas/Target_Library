"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import SocialIconsRow from "@/lib/SocialIconsRow";
import { ShiftConfig, WebsiteConfig, WebsiteTemplateId } from "@/lib/types";
import { formatShiftTiming } from "@/lib/shifts";
import { triggerPWAInstall } from "@/lib/PWAInstallPrompt";
import type { PublicLibraryReview } from "@/lib/reviews";
import type { BranchSummary } from "@/lib/branches";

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
  basePath?: string;
  reviews?: PublicLibraryReview[];
  reviewStats?: { count: number; average: number | null };
  branches?: BranchSummary[];
  rootBranchId?: string | null;
}

export const PRESET_HERO_BACKGROUNDS = [
  {
    id: "modern_hall",
    label: "Warm Wood Cubicles",
    url: "/images/hero-modern-hall.jpg",
  },
  {
    id: "bright_campus",
    label: "Sunlit Study Lounge",
    url: "/images/hero-bright-campus.jpg",
  },
  {
    id: "night_focus",
    label: "Night Focus Lamps",
    url: "/images/hero-night-focus.jpg",
  },
];

const TEMPLATE_THEMES: Record<
  WebsiteTemplateId,
  {
    pageBg: string;
    heroBg: string;
    cardBg: string;
    sectionTint: string;
    border: string;
    heading: string;
    muted: string;
    badge: string;
    primaryBtn: string;
    secondaryBtn: string;
    accentText: string;
    highlightCard: string;
    trustBg: string;
    popularRing: string;
  }
> = {
  modern_minimal: {
    pageBg: "bg-[#F8FAFC] text-slate-900",
    heroBg: "bg-[#0F172A] text-white",
    cardBg: "bg-white shadow-xs",
    sectionTint: "bg-slate-100/75 border-y border-slate-200/70",
    border: "border-slate-200/85",
    heading: "text-slate-900",
    muted: "text-slate-600",
    badge: "bg-indigo-50 text-indigo-800 border-indigo-200/80",
    primaryBtn: "bg-indigo-600 hover:bg-indigo-500 text-white",
    secondaryBtn: "bg-white hover:bg-slate-50 text-slate-900 border border-slate-200",
    accentText: "text-indigo-600",
    highlightCard: "bg-slate-950/65 backdrop-blur-xl border border-white/20 text-white",
    trustBg: "bg-slate-900 text-white",
    popularRing: "ring-2 ring-indigo-500/35 border-indigo-500/60",
  },
  dark_focus: {
    pageBg: "bg-neutral-950 text-neutral-100",
    heroBg: "bg-neutral-950 text-white",
    cardBg: "bg-neutral-900 shadow-sm shadow-black/30",
    sectionTint: "bg-neutral-900/50 border-y border-neutral-800",
    border: "border-neutral-800",
    heading: "text-white",
    muted: "text-neutral-400",
    badge: "bg-lime-400/10 text-lime-300 border-lime-400/25",
    primaryBtn: "bg-lime-400 hover:bg-lime-300 text-slate-950",
    secondaryBtn: "bg-neutral-900 hover:bg-neutral-800 text-white border border-neutral-700",
    accentText: "text-lime-400",
    highlightCard: "bg-neutral-950/75 backdrop-blur-xl border border-white/15 text-white",
    trustBg: "bg-neutral-900 border-y border-neutral-800 text-white",
    popularRing: "ring-2 ring-lime-400/35 border-lime-400/60",
  },
  warm_classic: {
    pageBg: "bg-[#FAF9F6] text-[#1C1917]",
    heroBg: "bg-[#18181B] text-white",
    cardBg: "bg-white shadow-xs",
    sectionTint: "bg-[#F3F1EC] border-y border-[#E7E4DC]",
    border: "border-[#E7E4DC]",
    heading: "text-[#1C1917]",
    muted: "text-[#57534E]",
    badge: "bg-orange-50 text-[#9A3412] border-orange-200/80",
    primaryBtn: "bg-[#C2410C] hover:bg-[#9A3412] text-white",
    secondaryBtn: "bg-white hover:bg-stone-50 text-[#1C1917] border border-[#E7E4DC]",
    accentText: "text-[#C2410C]",
    highlightCard: "bg-stone-950/65 backdrop-blur-xl border border-white/20 text-white",
    trustBg: "bg-[#1C1917] text-stone-100",
    popularRing: "ring-2 ring-[#C2410C]/30 border-[#C2410C]/60",
  },
  emerald_campus: {
    pageBg: "bg-[#F7FBF9] text-slate-900",
    heroBg: "bg-[#0F2421] text-white",
    cardBg: "bg-white shadow-xs",
    sectionTint: "bg-emerald-50/45 border-y border-emerald-200/60",
    border: "border-emerald-200/75",
    heading: "text-slate-900",
    muted: "text-slate-600",
    badge: "bg-emerald-50 text-emerald-900 border-emerald-200/80",
    primaryBtn: "bg-emerald-700 hover:bg-emerald-600 text-white",
    secondaryBtn: "bg-white hover:bg-emerald-50 text-emerald-950 border border-emerald-200",
    accentText: "text-emerald-700",
    highlightCard: "bg-teal-950/65 backdrop-blur-xl border border-white/20 text-white",
    trustBg: "bg-teal-950 text-emerald-50",
    popularRing: "ring-2 ring-emerald-600/30 border-emerald-600/60",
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

function getAmenityBenefit(label: string): { icon: string; chip: string; title: string; benefit: string } {
  const l = label.toLowerCase();
  if (l.includes("wi-fi") || l.includes("wifi") || l.includes("internet")) {
    return {
      icon: "📶",
      chip: "bg-sky-50 border-sky-200 text-sky-700",
      title: "High-Speed Fiber Wi-Fi",
      benefit: "Stream marathon lectures and download heavy test-series PDFs with zero buffering.",
    };
  }
  if (l.includes("power") || l.includes("backup") || l.includes("inverter")) {
    return {
      icon: "⚡",
      chip: "bg-amber-50 border-amber-200 text-amber-700",
      title: "24x7 Power & Desk Sockets",
      benefit: "Every cubicle has a dedicated plug point and full backup so your laptop never dies mid-test.",
    };
  }
  if (/\bac\b/.test(l) || l.includes("air condition")) {
    return {
      icon: "❄️",
      chip: "bg-cyan-50 border-cyan-200 text-cyan-700",
      title: "Silent Climate-Controlled AC",
      benefit: "Stay comfortable and alert through peak afternoon hours without fan or street noise.",
    };
  }
  if (l.includes("water") || l.includes("ro")) {
    return {
      icon: "💧",
      chip: "bg-blue-50 border-blue-200 text-blue-700",
      title: "Chilled & Normal RO Water",
      benefit: "Clean hydration steps away from your desk so you never waste time stepping outside.",
    };
  }
  if (l.includes("cctv") || l.includes("security") || l.includes("camera")) {
    return {
      icon: "📹",
      chip: "bg-rose-50 border-rose-200 text-rose-700",
      title: "24x7 CCTV & Quiet Discipline",
      benefit: "Monitored hall and attentive staff so your books and bag stay safe all day.",
    };
  }
  if (l.includes("desk") || l.includes("chair") || l.includes("ergonomic")) {
    return {
      icon: "🪑",
      chip: "bg-orange-50 border-orange-200 text-orange-700",
      title: "Ergonomic Cubicle Seating",
      benefit: "Wide desks with privacy partitions and supportive chairs built for 10+ hour sittings.",
    };
  }
  if (l.includes("locker")) {
    return {
      icon: "🔐",
      chip: "bg-violet-50 border-violet-200 text-violet-700",
      title: "Personal Book Lockers",
      benefit: "Leave heavy NCERTs and notes safely at your desk instead of carrying them daily.",
    };
  }
  if (l.includes("girl") || l.includes("women") || l.includes("female")) {
    return {
      icon: "👩",
      chip: "bg-pink-50 border-pink-200 text-pink-700",
      title: "Dedicated Girls Section",
      benefit: "Thoughtfully arranged seating zone with extra comfort, privacy, and peace of mind.",
    };
  }
  if (l.includes("news") || l.includes("magazine") || l.includes("book")) {
    return {
      icon: "📰",
      chip: "bg-emerald-50 border-emerald-200 text-emerald-700",
      title: "Daily Newspapers & Magazines",
      benefit: "Stay updated on current affairs with The Hindu, Indian Express, and monthly digests.",
    };
  }
  if (l.includes("24") || l.includes("open") || l.includes("hour")) {
    return {
      icon: "🕒",
      chip: "bg-indigo-50 border-indigo-200 text-indigo-700",
      title: "Extended Study Hours",
      benefit: "Early-morning to late-night access so you can study at your peak focus window.",
    };
  }
  return {
    icon: "✨",
    chip: "bg-amber-50 border-amber-200 text-amber-700",
    title: label,
    benefit: "Thoughtfully maintained to keep your daily 10-hour study routine smooth and distraction-free.",
  };
}

function getShiftEmoji(shiftName: string): string {
  const n = shiftName.toLowerCase();
  if (n.includes("full") || n.includes("all")) return "☀️";
  if (n.includes("morning")) return "🌅";
  if (n.includes("evening")) return "🌇";
  if (n.includes("night")) return "🌙";
  if (n.includes("afternoon")) return "🌤️";
  return "⏱️";
}

function getShiftTagline(shiftName: string): string {
  const n = shiftName.toLowerCase();
  if (n.includes("full") || n.includes("all")) return "Best for full-time serious exam prep";
  if (n.includes("morning")) return "Ideal for fresh early-day revision";
  if (n.includes("evening")) return "Great after college or coaching classes";
  if (n.includes("night")) return "Ultra-quiet late-hour deep work";
  if (n.includes("afternoon")) return "Peaceful mid-day mock test slot";
  return "Flexible self-study slot";
}

function IconCheck({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function IconClock({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function IconMapPin({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function IconPhone({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function IconShield({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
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
  basePath,
  reviews = [],
  reviewStats,
  branches = [],
  rootBranchId = null,
}: PublicSiteProps) {
  const [clientBase, setClientBase] = useState<string>(
    basePath !== undefined ? basePath : `/l/${encodeURIComponent(library.slug)}`
  );

  useEffect(() => {
    if (basePath !== undefined || typeof window === "undefined") return;
    // If the visitor opened an explicit /l/<slug>/... route (even from another tenant's subdomain),
    // always preserve `/l/<library.slug>` so /join, /student, and /desk never leak to the host's tenant.
    if (window.location.pathname.startsWith("/l/")) {
      return;
    }
    const host = window.location.hostname.toLowerCase().trim();
    const isPlatformRoot =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "karopadhai.com" ||
      host === "www.karopadhai.com" ||
      host.endsWith(".vercel.app");
    if (!isPlatformRoot) {
      setClientBase("");
    }
  }, [basePath]);

  const effectiveBase = basePath !== undefined ? basePath : clientBase;
  const studentHref = `${effectiveBase}/student`;
  const joinHref = `${effectiveBase}/join`;
  const deskHref = effectiveBase ? effectiveBase : "/desk";
  const reviewCount = reviewStats?.count ?? reviews.length;
  const reviewAverage = reviewStats?.average ?? null;
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [calcShiftId, setCalcShiftId] = useState<string>(shifts[0]?.id || "full_day");
  const [calcMonths, setCalcMonths] = useState<number>(1);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  // Progressive-enhancement fallback for sticky header auto-hide on scroll down
  useEffect(() => {
    if (previewMode || typeof window === "undefined") return;
    if (CSS.supports("container-type", "scroll-state")) return;

    let lastY = window.scrollY;
    const onScroll = () => {
      const bar = headerRef.current;
      if (!bar) return;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.max(0, Math.min(window.scrollY, maxScroll));
      if (y === lastY) return;
      bar.classList.toggle("is-hidden", y > lastY && y > bar.offsetHeight);
      lastY = y;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [previewMode]);

  // Close or navigate lightbox with keyboard
  useEffect(() => {
    if (lightboxIndex === null) return;
    const maxLen = Math.min(6, Math.max(1, ((config.photos || []).filter((p) => Boolean(p && p.trim())).length || PRESET_HERO_BACKGROUNDS.length)));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIndex(null);
      else if (e.key === "ArrowRight") setLightboxIndex((i) => (i === null ? 0 : (i + 1) % maxLen));
      else if (e.key === "ArrowLeft") setLightboxIndex((i) => (i === null ? 0 : (i - 1 + maxLen) % maxLen));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIndex, config.photos]);

  const templateId: WebsiteTemplateId =
    config.template_id && TEMPLATE_THEMES[config.template_id]
      ? config.template_id
      : "modern_minimal";
  const theme = TEMPLATE_THEMES[templateId];

  const customPhotos = (config.photos || []).filter((p) => Boolean(p && p.trim()));
  const galleryPhotos =
    customPhotos.length > 0
      ? customPhotos
      : PRESET_HERO_BACKGROUNDS.map((b) => b.url);

  const heroBackgroundImage =
    config.hero_style === "gradient" && !config.hero_image
      ? null
      : config.hero_image?.trim() && config.hero_image !== "/images/hero-modern-hall.jpg"
      ? config.hero_image.trim()
      : customPhotos[0] || config.hero_image?.trim() || "/images/hero-modern-hall.jpg";

  const heroTitle = config.selling_point?.trim()
    ? `${library.name} — ${config.selling_point.trim()}`
    : library.name;

  const tagline =
    config.tagline?.trim() ||
    `Dedicated individual study cubicles, silent AC environment, and high-speed Wi-Fi in ${library.city} — built for ${config.target_students || "UPSC, SSC, NEET & Competitive Exam Aspirants"}.`;

  const about =
    config.about?.trim() ||
    `Preparing from a noisy PG or crowded home costs hours of concentration every week. ${library.name} gives you a calm, climate-controlled study sanctuary in ${library.city} with your own dedicated cubicle, personal power socket, and disciplined peer environment so you can consistently put in 8–12 focused hours a day.`;

  const timings = config.timings?.trim() || "Open Daily • 6:00 AM – 12:00 AM";
  const amenities =
    config.amenities && config.amenities.length > 0
      ? config.amenities
      : DEFAULT_AMENITIES;
  const showPricing = config.show_shift_pricing !== false;
  const premiumSeats = useMemo(
    () =>
      (config.show_premium_seats ? config.premium_seats || [] : []).filter(
        (p) => p?.name?.trim() && Number(p.price) > 0
      ),
    [config.show_premium_seats, config.premium_seats]
  );

  const startingPrice = useMemo(() => {
    const prices = shifts
      .map((s) => Number(s.base_price || 0))
      .filter((n) => n > 0);
    return prices.length > 0 ? Math.min(...prices) : 600;
  }, [shifts]);

  const selectedCalcPremium = calcShiftId.startsWith("prem:")
    ? premiumSeats.find((p) => `prem:${p.id}` === calcShiftId)
    : undefined;
  const selectedCalcShift = shifts.find((s) => s.id === calcShiftId) || shifts[0];
  const calcMonthly = Number(
    selectedCalcPremium?.price || selectedCalcShift?.base_price || startingPrice || 600
  );
  const calcTotal = calcMonthly * calcMonths;

  const mapQuery = [library.name, library.address, library.city, "India"]
    .filter(Boolean)
    .join(", ");
  const hasCoords = typeof config.latitude === "number" && typeof config.longitude === "number";
  const mapEmbedUrl = hasCoords
    ? `https://www.google.com/maps?q=${config.latitude},${config.longitude}&z=16&output=embed`
    : `https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed`;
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
  const landlineDisplay = config.landline_number?.trim() || "";
  const landlineHref = landlineDisplay ? `tel:${landlineDisplay.replace(/[^\d+]/g, "")}` : null;
  const primaryPhoneDisplay = library.phone?.trim() || landlineDisplay;
  const telHref = primaryPhoneDisplay ? `tel:${primaryPhoneDisplay.replace(/[^\d+]/g, "")}` : null;

  const defaultFaqItems = [
    {
      q: "Can I visit and see the study hall before joining?",
      a: `Yes! Walk in anytime during ${timings} for a free tour of the reading hall, or tap "Book Seat Online" to reserve a trial desk.`,
    },
    {
      q: "How do I reserve my preferred cubicle?",
      a: `Click "${config.primary_cta?.trim() || "Book Seat Online"}", pick your preferred shift, and submit your admission request in 60 seconds—no app download required.`,
    },
    {
      q: "What is included in the monthly fee?",
      a: `Every plan includes ${amenities.slice(0, 5).join(", ")}, plus access to your live Student Portal for digital receipts and renewal reminders.`,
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
  const primaryCtaLabel = config.primary_cta?.trim() || "Book Seat Online →";

  // Identify the highest-value / full-day shift to highlight in Monthly Plans
  const popularShiftId = useMemo(() => {
    const full = shifts.find((s) => s.name.toLowerCase().includes("full"));
    if (full) return full.id;
    return shifts[Math.min(1, Math.max(0, shifts.length - 1))]?.id;
  }, [shifts]);

  return (
    <div
      className={`min-h-screen flex flex-col overflow-x-hidden ${
        previewMode ? "pb-20" : "pb-24 md:pb-0"
      } ${theme.pageBg}`}
    >
      {/* Minimalist Smart Sticky Header */}
      <header
        ref={headerRef}
        data-menu-open={mobileMenuOpen ? "true" : "false"}
        className={`${previewMode ? "" : "smart-header"} border-b ${theme.border} backdrop-blur-xl sticky top-0 z-30 ${theme.cardBg}`}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            {library.logo_url ? (
              <img
                src={library.logo_url}
                alt={library.name}
                width={40}
                height={40}
                className="w-10 h-10 rounded-xl object-cover ring-1 ring-black/10 shrink-0 shadow-xs"
              />
            ) : (
              <div
                style={primaryBtnStyle}
                className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 shadow-xs ${theme.primaryBtn}`}
              >
                {library.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className={`font-black text-sm sm:text-base tracking-tight truncate ${theme.heading}`}>
                {library.name}
              </div>
              <div className={`text-[11px] flex items-center gap-1 truncate ${theme.muted}`}>
                <IconMapPin className="w-3 h-3 shrink-0 opacity-75" />
                <span className="truncate">{library.city} • {totalSeats} Seats</span>
              </div>
            </div>
          </div>

          {!forceMobile && (
            <nav className="hidden md:flex items-center gap-6 text-xs font-semibold">
              <a href="#why-us" className={`${theme.muted} hover:opacity-80 transition`}>
                Why Us
              </a>
              <a href="#facilities" className={`${theme.muted} hover:opacity-80 transition`}>
                Facilities
              </a>
              {shifts.length > 0 && (
                <a href="#timings" className={`${theme.muted} hover:opacity-80 transition`}>
                  Timings
                </a>
              )}
              {showPricing && shifts.length > 0 && (
                <a href="#plans" className={`${theme.muted} hover:opacity-80 transition`}>
                  Plans &amp; Fees
                </a>
              )}
              <a href="#location" className={`${theme.muted} hover:opacity-80 transition`}>
                Location
              </a>
            </nav>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!forceMobile && (
              <>
                <button
                  type="button"
                  onClick={() => triggerPWAInstall()}
                  className={`hidden lg:inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.secondaryBtn}`}
                  title={`Install ${library.name} App`}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                  </svg>
                  <span>App</span>
                </button>
                <Link
                  href={deskHref}
                  className={`hidden md:inline-flex px-3 py-2 rounded-xl text-xs font-semibold transition ${theme.secondaryBtn}`}
                  title="Librarian & Owner Desk Login"
                >
                  Librarian Login
                </Link>
                <Link
                  href={studentHref}
                  className={`hidden sm:inline-flex px-3 py-2 rounded-xl text-xs font-semibold transition ${theme.secondaryBtn}`}
                >
                  Student Portal
                </Link>
              </>
            )}
            <Link
              href={joinHref}
              style={primaryBtnStyle}
              className={`px-4 sm:px-5 py-2 rounded-full text-xs font-bold shadow-sm transition active:scale-95 whitespace-nowrap ${theme.primaryBtn}`}
            >
              <span className={forceMobile ? "inline" : "sm:hidden"}>Book Seat</span>
              {!forceMobile && <span className="hidden sm:inline">{primaryCtaLabel}</span>}
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="library-mobile-menu"
              aria-label="Toggle navigation menu"
              className={`${forceMobile ? "inline-flex" : "md:hidden inline-flex"} w-9 h-9 rounded-full items-center justify-center border ${theme.border} ${theme.heading} cursor-pointer`}
            >
              {mobileMenuOpen ? (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            id="library-mobile-menu"
            aria-label="Mobile"
            className={`${forceMobile ? "block" : "md:hidden"} border-t ${theme.border} ${theme.cardBg} px-4 py-3 space-y-1.5 text-xs font-semibold shadow-lg`}
          >
            <a href="#why-us" onClick={() => setMobileMenuOpen(false)} className={`block py-2 px-3 rounded-xl ${theme.heading} hover:bg-black/5`}>
              🎯 Why {library.name}
            </a>
            <a href="#facilities" onClick={() => setMobileMenuOpen(false)} className={`block py-2 px-3 rounded-xl ${theme.heading} hover:bg-black/5`}>
              ✨ Facilities &amp; Cubicles
            </a>
            {shifts.length > 0 && (
              <a href="#timings" onClick={() => setMobileMenuOpen(false)} className={`block py-2 px-3 rounded-xl ${theme.heading} hover:bg-black/5`}>
                🕒 Shift Timings
              </a>
            )}
            {showPricing && shifts.length > 0 && (
              <a href="#plans" onClick={() => setMobileMenuOpen(false)} className={`block py-2 px-3 rounded-xl ${theme.heading} hover:bg-black/5`}>
                💳 Monthly Plans &amp; Fees
              </a>
            )}
            <a href="#location" onClick={() => setMobileMenuOpen(false)} className={`block py-2 px-3 rounded-xl ${theme.heading} hover:bg-black/5`}>
              📍 Location &amp; Directions
            </a>
            <div className="pt-2 mt-2 border-t border-black/5 grid grid-cols-3 gap-1.5">
              <Link
                href={studentHref}
                className={`py-2.5 px-2 rounded-xl text-center font-bold ${theme.secondaryBtn}`}
              >
                Student
              </Link>
              <Link
                href={deskHref}
                className={`py-2.5 px-2 rounded-xl text-center font-bold ${theme.secondaryBtn}`}
              >
                Librarian
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  triggerPWAInstall();
                }}
                className={`py-2.5 px-2 rounded-xl text-center font-bold cursor-pointer ${theme.secondaryBtn}`}
              >
                Get App
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* 1. HERO SECTION (Editorial Split + Scroll Parallax) */}
      <section className={`hero-parallax-stage relative overflow-clip ${theme.heroBg}`}>
        {heroBackgroundImage ? (
          <>
            <img
              src={heroBackgroundImage}
              alt={`${library.name} study hall interior`}
              fetchPriority="high"
              width={1200}
              height={900}
              className="hero-parallax-media absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/76 to-slate-950/45" />
          </>
        ) : (
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage: "radial-gradient(rgba(255,255,255,0.35) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />
        )}

        <div
          className={`max-w-6xl mx-auto px-4 sm:px-6 ${
            forceMobile ? "py-10 grid-cols-1 gap-6" : "py-12 sm:py-20 grid-cols-1 lg:grid-cols-12 gap-10"
          } relative z-10 grid items-center`}
        >
          <div className={`${forceMobile ? "" : "lg:col-span-7"} space-y-5`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 backdrop-blur-md text-emerald-200 border border-emerald-400/30">
                <IconShield className="w-3.5 h-3.5 shrink-0" />
                <span>Verified Study Sanctuary</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-500/20 backdrop-blur-md text-amber-100 border border-amber-400/30">
                <IconClock className="w-3.5 h-3.5 shrink-0" />
                <span>{timings}</span>
              </span>
            </div>

            <h1
              className="text-balance font-black tracking-[-0.03em] leading-[1.06] text-white"
              style={{ fontSize: forceMobile ? "1.6rem" : "clamp(2rem, 4.4vw, 3.6rem)" }}
            >
              {heroTitle}
            </h1>
            <p className={`text-pretty ${forceMobile ? "text-sm" : "text-sm sm:text-lg"} max-w-2xl leading-relaxed text-slate-200`}>
              {tagline}
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
              <Link
                href={joinHref}
                style={primaryBtnStyle}
                className={`px-7 py-3.5 rounded-full text-sm font-extrabold shadow-lg transition active:scale-[0.98] text-center ${
                  customAccent ? "" : "bg-white text-slate-950 hover:bg-slate-100"
                }`}
              >
                {primaryCtaLabel}
              </Link>
              <div className="grid grid-cols-2 sm:flex gap-2.5">
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-3.5 rounded-full text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition text-center flex items-center justify-center gap-1.5"
                  >
                    <span>WhatsApp Inquiry</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCheckDistance}
                  disabled={geoLoading}
                  className={`${
                    waHref ? "" : "col-span-2"
                  } px-5 py-3.5 rounded-full text-xs sm:text-sm font-bold bg-white/10 hover:bg-white/20 backdrop-blur-md text-white border border-white/25 transition cursor-pointer text-center inline-flex items-center justify-center gap-1.5`}
                >
                  <IconMapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {geoLoading
                      ? "Locating..."
                      : distanceKm !== null
                      ? `${distanceKm} km away`
                      : "Distance"}
                  </span>
                </button>
              </div>
            </div>
            {geoError && (
              <p className="text-xs text-amber-200 font-medium">{geoError}</p>
            )}
          </div>

          {/* Right Highlight Admission Card */}
          <div className={`${forceMobile ? "" : "lg:col-span-5 hero-float-slow"}`}>
            <div className={`rounded-[28px] p-5 sm:p-7 shadow-2xl space-y-5 ${theme.highlightCard}`}>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/15">
                <div className="flex items-center gap-2.5 min-w-0">
                  {library.logo_url && (
                    <img
                      src={library.logo_url}
                      alt={library.name}
                      className="w-8 h-8 rounded-lg object-cover ring-1 ring-white/25 shrink-0"
                    />
                  )}
                  <span className="text-xs font-extrabold uppercase tracking-wider text-white/90 truncate">
                    Seat Membership
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold shrink-0">
                  {totalSeats} Total Seats
                </span>
              </div>

              <div>
                <div className="text-xs text-white/75 font-medium">Monthly plans starting from</div>
                <div className="text-3xl sm:text-4xl font-black tracking-tight mt-1">
                  ₹{Number.isFinite(startingPrice) ? startingPrice.toLocaleString("en-IN") : "600"}
                  <span className="text-sm font-semibold text-white/75"> / month</span>
                </div>
              </div>

              <div className="space-y-2.5 text-xs text-white/95">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                    <IconCheck className="w-3 h-3 text-emerald-300" />
                  </span>
                  <span>Dedicated individual desk &amp; power socket</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                    <IconCheck className="w-3 h-3 text-emerald-300" />
                  </span>
                  <span>{shifts.length} flexible morning, evening &amp; full-day shifts</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                    <IconCheck className="w-3 h-3 text-emerald-300" />
                  </span>
                  <span>Digital fee receipts, Student Portal &amp; Free AI Study Hub</span>
                </div>
              </div>

              <Link
                href={joinHref}
                className="w-full py-3.5 rounded-full bg-white text-slate-950 font-extrabold text-xs text-center block shadow-md hover:bg-slate-100 transition"
              >
                Reserve Your Seat Online →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Key Metrics Strip */}
      <section className={`py-6 px-4 ${theme.trustBg}`}>
        <div className={`max-w-6xl mx-auto grid ${forceMobile ? "grid-cols-2" : "grid-cols-2 md:grid-cols-4"} gap-6 text-center`}>
          <div className="py-1">
            <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-amber-300">{totalSeats}+</div>
            <div className="text-[11px] opacity-80 uppercase tracking-[0.12em] font-semibold mt-1">Dedicated Cubicles</div>
          </div>
          <div className="py-1">
            <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-sky-300">{shifts.length} Shifts</div>
            <div className="text-[11px] opacity-80 uppercase tracking-[0.12em] font-semibold mt-1">Flexible Timings</div>
          </div>
          <div className="py-1">
            <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-emerald-300">
              ₹{Number.isFinite(startingPrice) ? startingPrice : 600}
            </div>
            <div className="text-[11px] opacity-80 uppercase tracking-[0.12em] font-semibold mt-1">Starting Monthly</div>
          </div>
          <div className="py-1">
            <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-rose-300">100%</div>
            <div className="text-[11px] opacity-80 uppercase tracking-[0.12em] font-semibold truncate px-1 mt-1">
              {config.target_students || "Exam-Focused Quiet Zone"}
            </div>
          </div>
        </div>
      </section>

      {/* Scrolled Story Sections */}
      <div className="flex-1 w-full">
        <main className="w-full">
          {/* 2. WHY THIS LIBRARY (Problem/Solution + Study Spaces) */}
          <section id="why-us" className={`scroll-reveal max-w-6xl mx-auto px-4 sm:px-6 ${forceMobile ? "py-10" : "py-14 sm:py-20"} space-y-10`}>
            <div className={`rounded-[32px] border ${theme.border} ${theme.cardBg} p-6 sm:p-10 shadow-sm grid grid-cols-1 ${forceMobile ? "" : "lg:grid-cols-12"} gap-6 items-center`}>
              <div className={`${forceMobile ? "" : "lg:col-span-7"} space-y-3.5`}>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${theme.badge}`}>
                  <span>🎯</span> Why Serious Aspirants Choose Us
                </span>
                <h2 className={`text-2xl sm:text-3xl font-black tracking-tight leading-[1.15] ${theme.heading}`}>
                  Stop Losing Study Hours to Noise, Heat, and Home Distractions
                </h2>
                <p className={`text-sm sm:text-base leading-relaxed whitespace-pre-line ${theme.muted}`}>
                  {about}
                </p>
                {config.landmark && (
                  <div className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border ${theme.badge}`}>
                    <span>📍</span>
                    <span>{config.landmark}</span>
                  </div>
                )}
              </div>

              <div className={`${forceMobile ? "" : "lg:col-span-5"} grid grid-cols-1 gap-3`}>
                <div className={`p-4 rounded-2xl border ${theme.border} bg-amber-50/40 dark:bg-white/[0.03]`}>
                  <div className={`text-xs font-extrabold flex items-center gap-1.5 ${theme.heading}`}>
                    <span>🤫</span> Pin-Drop Silence All Day
                  </div>
                  <p className={`text-xs mt-1 leading-relaxed ${theme.muted}`}>
                    A hall full of peers preparing for UPSC, State PSC, and competitive exams keeps you naturally disciplined.
                  </p>
                </div>
                <div className={`p-4 rounded-2xl border ${theme.border} bg-emerald-50/40 dark:bg-white/[0.03]`}>
                  <div className={`text-xs font-extrabold flex items-center gap-1.5 ${theme.heading}`}>
                    <span>🪑</span> Your Own Consistent Desk
                  </div>
                  <p className={`text-xs mt-1 leading-relaxed ${theme.muted}`}>
                    Walk in, plug in your laptop, and start revising immediately—zero setup friction.
                  </p>
                </div>
              </div>
            </div>

            {/* See Your Study Space Gallery */}
            <div id="gallery" className="space-y-4">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${theme.badge}`}>
                    <span>📸</span> See Your Study Space
                  </span>
                  <h3 className={`text-lg sm:text-xl font-black tracking-tight mt-1.5 ${theme.heading}`}>
                    Quiet Cubicles Built for Long Sittings
                  </h3>
                </div>
                <span className={`text-xs ${theme.muted}`}>Tap photo to expand</span>
              </div>

              <div className={`grid ${forceMobile ? "grid-cols-1 gap-3" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"}`}>
                {galleryPhotos.slice(0, 6).map((src, idx) => (
                  <button
                    type="button"
                    key={`${src.slice(0, 32)}-${idx}`}
                    onClick={() => setLightboxIndex(idx)}
                    aria-label={`Expand study space photo ${idx + 1}`}
                    className={`group relative rounded-2xl overflow-clip border ${theme.border} ${theme.cardBg} aspect-[16/10] shadow-sm cursor-pointer`}
                  >
                    <img
                      src={src}
                      alt={`${library.name} study cubicle view ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 3. FACILITIES & AMENITIES (Benefit-Led Cards) */}
          <section id="facilities" className={`scroll-reveal ${theme.sectionTint} ${forceMobile ? "py-10" : "py-14 sm:py-20"}`}>
            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
              <div className="max-w-2xl">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${theme.badge}`}>
                  <span>✨</span> Designed for 10-Hour Study Days
                </span>
                <h2 className={`text-xl sm:text-2xl font-black tracking-tight mt-2 ${theme.heading}`}>
                  Every Facility You Need Under One Roof
                </h2>
                <p className={`text-xs sm:text-sm mt-1 ${theme.muted}`}>
                  Everything here is tuned so you never have to break momentum during your revision schedule.
                </p>
              </div>

              <div className={`grid grid-cols-1 ${forceMobile ? "" : "sm:grid-cols-2 lg:grid-cols-3"} gap-4`}>
                {amenities.map((item) => {
                  const info = getAmenityBenefit(item);
                  return (
                    <div
                      key={item}
                      className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-5 space-y-2.5 hover:shadow-md transition`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 text-sm ${info.chip}`}>
                          {info.icon}
                        </span>
                        <h3 className={`font-extrabold text-sm tracking-tight ${theme.heading}`}>{info.title}</h3>
                      </div>
                      <p className={`text-xs leading-relaxed ${theme.muted}`}>{info.benefit}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 4. SHIFT TIMINGS (Separate Schedule Section) */}
          {shifts.length > 0 && (
            <section id="timings" className={`scroll-reveal max-w-6xl mx-auto px-4 sm:px-6 ${forceMobile ? "py-10" : "py-14 sm:py-20"} space-y-6`}>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${theme.badge}`}>
                    <span>🕒</span> Daily Schedule
                  </span>
                  <h2 className={`text-xl sm:text-2xl font-black tracking-tight mt-2 ${theme.heading}`}>
                    Shift Timings That Fit Your Routine
                  </h2>
                  <p className={`text-xs sm:text-sm mt-1 ${theme.muted}`}>
                    Pick a single focused slot or reserve a full-day cubicle. Open {timings}.
                  </p>
                </div>
              </div>

              <div className={`grid grid-cols-1 ${forceMobile ? "" : "sm:grid-cols-2 lg:grid-cols-4"} gap-4`}>
                {shifts.map((shift) => (
                  <div
                    key={shift.id}
                    className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-5 space-y-2.5`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-extrabold text-sm ${theme.heading}`}>{shift.name}</span>
                      <span className="text-base shrink-0">{getShiftEmoji(shift.name)}</span>
                    </div>
                    <div className={`text-xs font-bold ${theme.accentText}`}>
                      {formatShiftTiming(shift)}
                    </div>
                    <p className={`text-[11px] leading-relaxed ${theme.muted}`}>
                      {getShiftTagline(shift.name)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 5. MONTHLY PLANS & PRICING (Separate Pricing Section + Estimator) */}
          {((showPricing && shifts.length > 0) || premiumSeats.length > 0) && (
            <section id="plans" className={`scroll-reveal ${theme.sectionTint} ${forceMobile ? "py-10" : "py-14 sm:py-20"}`}>
              <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
                <div className={`flex flex-col ${forceMobile ? "" : "lg:flex-row lg:items-end"} justify-between gap-4`}>
                  <div>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${theme.badge}`}>
                      <span>💳</span> Monthly Plans &amp; Pricing
                    </span>
                    <h2 className={`text-xl sm:text-2xl font-black tracking-tight mt-2 ${theme.heading}`}>
                      Transparent Plans, Zero Hidden Fees
                    </h2>
                    <p className={`text-xs sm:text-sm mt-1 ${theme.muted}`}>
                      All facilities included. Estimate multi-month fees instantly below.
                    </p>
                  </div>

                  {/* Interactive Fee Estimator */}
                  <div className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-3.5 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-bold ${theme.heading}`}>🧮 Fee Estimator</span>
                      <span className={`text-sm font-black tabular-nums sm:hidden ${theme.accentText}`}>
                        ₹{calcTotal.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <select
                      value={calcShiftId}
                      onChange={(e) => setCalcShiftId(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs font-semibold"
                    >
                      {showPricing &&
                        shifts.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} (₹{s.base_price}/mo)
                          </option>
                        ))}
                      {premiumSeats.map((p) => (
                        <option key={`prem:${p.id}`} value={`prem:${p.id}`}>
                          ⭐ {p.name} (₹{p.price}/mo)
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
                    <span className={`hidden sm:inline text-sm font-black tabular-nums ${theme.accentText}`}>
                      ₹{calcTotal.toLocaleString("en-IN")}
                    </span>
                    <Link
                      href={joinHref}
                      style={primaryBtnStyle}
                      className={`px-3.5 py-2 rounded-full text-xs font-bold text-center whitespace-nowrap transition ${theme.primaryBtn}`}
                    >
                      Book Plan →
                    </Link>
                  </div>
                </div>

                {showPricing && shifts.length > 0 && (
                  <div className={`grid grid-cols-1 ${forceMobile ? "" : "sm:grid-cols-2 lg:grid-cols-4"} gap-4`}>
                    {shifts.map((shift) => {
                      const isPopular = shift.id === popularShiftId;
                      return (
                        <div
                          key={shift.id}
                          className={`rounded-[24px] border ${
                            isPopular ? theme.popularRing : theme.border
                          } ${theme.cardBg} p-5 flex flex-col justify-between gap-4 hover:shadow-lg transition relative`}
                        >
                          {isPopular && (
                            <span className={`self-start px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${theme.badge}`}>
                              Most Popular
                            </span>
                          )}
                          <div>
                            <div className={`font-extrabold text-base ${theme.heading}`}>{shift.name}</div>
                            <div className={`text-xs mt-1 ${theme.muted}`}>
                              {formatShiftTiming(shift)}
                            </div>
                          </div>
                          <div className="space-y-3 pt-3 border-t border-black/5 dark:border-white/5">
                            <div className="flex items-baseline justify-between">
                              <span className={`text-3xl font-black tabular-nums ${theme.heading}`}>
                                ₹{Number(shift.base_price || 0).toLocaleString("en-IN")}
                              </span>
                              <span className={`text-[11px] font-medium ${theme.muted}`}>/ month</span>
                            </div>
                            <Link
                              href={joinHref}
                              style={primaryBtnStyle}
                              className={`w-full py-2.5 rounded-full text-xs font-bold text-center block transition ${theme.primaryBtn}`}
                            >
                              Book {shift.name} →
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {premiumSeats.length > 0 && (
                  <div className="pt-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          <span>⭐</span> {config.premium_seats_title?.trim() || "Premium & VIP Seating"}
                        </span>
                      </div>
                      <span className={`text-xs font-medium ${theme.muted}`}>
                        Upgraded comfort &amp; reserved priority desks
                      </span>
                    </div>

                    <div className={`grid grid-cols-1 ${forceMobile ? "" : "sm:grid-cols-2 lg:grid-cols-3"} gap-4`}>
                      {premiumSeats.map((tier) => (
                        <div
                          key={tier.id}
                          className={`rounded-[24px] border-2 border-amber-500/35 ${theme.cardBg} p-5 flex flex-col justify-between gap-4 hover:shadow-lg transition relative`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                ⭐ {tier.badge?.trim() || "Premium Seat"}
                              </span>
                              {tier.seat_range?.trim() && (
                                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${theme.border} ${theme.muted}`}>
                                  {tier.seat_range}
                                </span>
                              )}
                            </div>
                            <div className={`font-extrabold text-base ${theme.heading}`}>{tier.name}</div>
                            {tier.description?.trim() && (
                              <p className={`text-xs leading-relaxed ${theme.muted}`}>
                                {tier.description}
                              </p>
                            )}
                          </div>
                          <div className="space-y-3 pt-3 border-t border-black/5 dark:border-white/5">
                            <div className="flex items-baseline justify-between">
                              <span className={`text-3xl font-black tabular-nums ${theme.heading}`}>
                                ₹{Number(tier.price || 0).toLocaleString("en-IN")}
                              </span>
                              <span className={`text-[11px] font-medium ${theme.muted}`}>/ month</span>
                            </div>
                            <Link
                              href={joinHref}
                              style={primaryBtnStyle}
                              className={`w-full py-2.5 rounded-full text-xs font-bold text-center block transition ${theme.primaryBtn}`}
                            >
                              Book {tier.name} →
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 5B. MULTI-BRANCH LOCATIONS & ADMISSION */}
          {branches.length > 1 && (
            <section id="branches" className={`scroll-reveal max-w-6xl mx-auto px-4 sm:px-6 ${forceMobile ? "pt-10" : "pt-14 sm:pt-20"} space-y-6`}>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${theme.badge}`}>
                    <span>🏢</span> {branches.length} Locations
                  </span>
                  <h2 className={`text-xl sm:text-3xl font-black tracking-tight mt-2 ${theme.heading}`}>
                    Choose Your Nearest Branch
                  </h2>
                  <p className={`text-xs sm:text-sm mt-1 ${theme.muted}`}>
                    Compare seats, timings, and addresses across all branches — then join directly online.
                  </p>
                </div>
              </div>

              <div className={`grid grid-cols-1 ${forceMobile ? "" : "md:grid-cols-2 lg:grid-cols-3"} gap-4`}>
                {branches.map((branch) => {
                  const isCurrent = branch.slug === library.slug;
                  const isMain = rootBranchId ? branch.id === rootBranchId : false;
                  const mainBranch = branches.find((b) => b.id === rootBranchId) || branches[0];
                  const mainBrandOrigin =
                    mainBranch?.subdomain && mainBranch.subdomain.trim()
                      ? `https://${encodeURIComponent(mainBranch.subdomain.trim())}.karopadhai.com`
                      : "";
                  const branchPrices = (branch.shifts_config || [])
                    .map((s: any) => Number(s.base_price ?? s.price ?? 0))
                    .filter((n) => Number.isFinite(n) && n > 0);
                  const minBranchFee = branchPrices.length > 0 ? Math.min(...branchPrices) : null;
                  const branchSiteHref = isMain
                    ? mainBrandOrigin || `/l/${encodeURIComponent(branch.slug)}/site`
                    : `${mainBrandOrigin}/l/${encodeURIComponent(branch.slug)}/site`;
                  const branchJoinHref = isCurrent
                    ? joinHref
                    : `${mainBrandOrigin}/l/${encodeURIComponent(branch.slug)}/join`;

                  return (
                    <div
                      key={branch.id}
                      className={`rounded-3xl border p-5 flex flex-col justify-between gap-4 transition ${
                        isCurrent
                          ? `${theme.highlightCard} ring-2 ring-rose-500/20`
                          : `${theme.cardBg} ${theme.border}`
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className={`font-black text-base ${theme.heading}`}>{branch.name}</h3>
                            <p className={`text-xs mt-0.5 ${theme.muted}`}>
                              📍 {branch.address || branch.city || "India"}
                            </p>
                          </div>
                          <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border shrink-0 ${theme.badge}`}>
                            {isCurrent ? "Current" : isMain ? "Main" : "Branch"}
                          </span>
                        </div>

                        <div className={`flex flex-wrap items-center gap-2 text-[11px] font-bold ${theme.muted}`}>
                          <span>🪑 {branch.total_seats} Seats</span>
                          {minBranchFee !== null && <span>• From ₹{minBranchFee}/mo</span>}
                          {branch.phone && <span>• 📞 {branch.phone}</span>}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <Link
                          href={branchJoinHref}
                          style={primaryBtnStyle}
                          className={`px-3 py-2.5 rounded-xl text-xs font-bold text-center transition ${theme.primaryBtn}`}
                        >
                          Join Branch →
                        </Link>
                        {isCurrent ? (
                          <a
                            href="#plans"
                            className={`px-3 py-2.5 rounded-xl text-xs font-bold text-center transition ${theme.secondaryBtn}`}
                          >
                            View Plans
                          </a>
                        ) : (
                          <a
                            href={branchSiteHref}
                            className={`px-3 py-2.5 rounded-xl text-xs font-bold text-center transition ${theme.secondaryBtn}`}
                          >
                            Branch Details
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 6. LOCATION & DIRECTIONS */}
          <section id="location" className={`scroll-reveal max-w-6xl mx-auto px-4 sm:px-6 ${forceMobile ? "py-10" : "py-14 sm:py-20"}`}>
            <div
              className={`rounded-[32px] border ${theme.border} ${theme.cardBg} p-6 sm:p-8 shadow-sm grid grid-cols-1 ${
                forceMobile ? "" : "lg:grid-cols-12"
              } gap-6 items-center`}
            >
              <div className={`${forceMobile ? "" : "lg:col-span-5"} space-y-4`}>
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${theme.badge}`}>
                    <span>📍</span> Easy to Reach
                  </span>
                  <h2 className={`text-lg sm:text-2xl font-black tracking-tight mt-2 ${theme.heading}`}>
                    Location &amp; Directions
                  </h2>
                </div>
                <p className={`text-sm flex items-start gap-2 ${theme.muted}`}>
                  <span className="shrink-0">🗺️</span>
                  <span>{library.address || `${library.city}, India`}</span>
                </p>
                {config.landmark && (
                  <p className={`text-xs font-semibold ${theme.accentText}`}>
                    📌 Landmark: {config.landmark}
                  </p>
                )}
                {library.phone && (
                  <p className={`text-sm font-bold flex items-center gap-2 ${theme.heading}`}>
                    <span>📞</span>
                    <a href={`tel:${library.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">
                      {library.phone}
                    </a>
                  </p>
                )}
                {landlineDisplay && landlineDisplay !== library.phone && (
                  <p className={`text-sm font-bold flex items-center gap-2 ${theme.heading}`}>
                    <span>☎️</span>
                    <a href={landlineHref || "#"} className="hover:underline">
                      Landline: {landlineDisplay}
                    </a>
                  </p>
                )}
                {distanceKm !== null && (
                  <div className={`inline-block px-3 py-1.5 rounded-xl text-xs font-bold border ${theme.badge}`}>
                    Approx. {distanceKm} km from your current location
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
                    Open Google Maps
                  </a>
                  <button
                    type="button"
                    onClick={handleCheckDistance}
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer text-center ${theme.secondaryBtn}`}
                  >
                    Check My Distance
                  </button>
                </div>
              </div>

              <div className={forceMobile ? "" : "lg:col-span-7"}>
                <div className={`rounded-2xl overflow-clip border ${theme.border} h-56 sm:h-72 bg-slate-100`}>
                  <iframe
                    title={`${library.name} map`}
                    src={mapEmbedUrl}
                    loading="lazy"
                    className="w-full h-full border-0"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 7. VERIFIED STUDENT REVIEWS & COMMUNITY FEEDBACK */}
          <section id="reviews" className={`${theme.sectionTint} ${forceMobile ? "py-10" : "py-12 sm:py-16"}`}>
            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${theme.badge}`}>
                    {reviewCount > 0 ? "Verified Student Reviews" : "Student Feedback"}
                  </span>
                  <h2 className={`text-xl sm:text-2xl font-black tracking-tight mt-2 ${theme.heading}`}>
                    {reviewCount > 0
                      ? `Rated ${reviewAverage?.toFixed(1) ?? "—"} / 5 by ${reviewCount} Verified ${reviewCount === 1 ? "Student" : "Students"}`
                      : "Verified Student Reviews"}
                  </h2>
                </div>
                {!previewMode && (
                  <Link
                    href={`${studentHref}#review`}
                    className={`self-start sm:self-auto px-4 py-2.5 rounded-full text-xs font-bold transition whitespace-nowrap ${theme.secondaryBtn}`}
                  >
                    Write a Verified Review →
                  </Link>
                )}
              </div>

              {reviews.length > 0 ? (
                <div
                  className={`grid grid-cols-1 ${
                    forceMobile
                      ? ""
                      : reviews.length === 1
                      ? "max-w-xl"
                      : reviews.length === 2
                      ? "md:grid-cols-2"
                      : "md:grid-cols-3"
                  } gap-4`}
                >
                  {reviews.map((rev) => (
                    <article
                      key={rev.id}
                      className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-5 shadow-sm flex flex-col justify-between gap-4`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-amber-400 text-xs tracking-widest" aria-label={`${rev.rating} out of 5 stars`}>
                            {"★".repeat(Math.max(1, Math.min(5, rev.rating)))}
                            <span className="opacity-25">
                              {"★".repeat(Math.max(0, 5 - rev.rating))}
                            </span>
                          </div>
                          <span className={`text-[10px] font-bold uppercase tracking-wider ${theme.accentText}`}>
                            Verified
                          </span>
                        </div>
                        {rev.title && (
                          <h3 className={`text-sm font-black ${theme.heading}`}>{rev.title}</h3>
                        )}
                        <p className={`text-xs sm:text-sm leading-relaxed ${theme.muted}`}>
                          &ldquo;{rev.comment}&rdquo;
                        </p>
                        {rev.owner_reply && (
                          <div className="mt-3 pt-2.5 border-t border-black/5 dark:border-white/10 text-[11px]">
                            <span className={`font-bold ${theme.heading}`}>Owner reply: </span>
                            <span className={theme.muted}>{rev.owner_reply}</span>
                          </div>
                        )}
                      </div>
                      <div className="pt-3 border-t border-black/5 dark:border-white/5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${theme.badge}`}>
                            {rev.display_name.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className={`font-extrabold text-xs truncate ${theme.heading}`}>
                              {rev.display_name}
                            </div>
                            <div className={`text-[10px] ${theme.muted}`}>
                              {new Date(rev.created_at).toLocaleDateString("en-IN", {
                                month: "short",
                                year: "numeric",
                              })}
                            </div>
                          </div>
                        </div>
                        {rev.exam_tag && (
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${theme.badge}`}>
                            {rev.exam_tag}
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : testimonials.length > 0 ? (
                <div
                  className={`grid grid-cols-1 ${
                    forceMobile
                      ? ""
                      : testimonials.length === 1
                      ? "max-w-xl"
                      : testimonials.length === 2
                      ? "md:grid-cols-2"
                      : "md:grid-cols-3"
                  } gap-4`}
                >
                  {testimonials.map((t, idx) => (
                    <div
                      key={`${t.name}-${idx}`}
                      className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-5 shadow-sm flex flex-col justify-between gap-4`}
                    >
                      <p className={`text-xs sm:text-sm leading-relaxed ${theme.muted}`}>
                        &ldquo;{t.quote}&rdquo;
                      </p>
                      <div className="pt-3 border-t border-black/5 dark:border-white/5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${theme.badge}`}>
                            {t.name.slice(0, 2).toUpperCase()}
                          </span>
                          <span className={`font-extrabold text-xs truncate ${theme.heading}`}>{t.name}</span>
                        </div>
                        {t.exam && (
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${theme.badge}`}>
                            {t.exam}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`rounded-2xl border ${theme.border} ${theme.cardBg} p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                  <div className="space-y-1">
                    <h3 className={`text-sm sm:text-base font-black ${theme.heading}`}>
                      Studying at {library.name}?
                    </h3>
                    <p className={`text-xs sm:text-sm ${theme.muted}`}>
                      Sign in to your Student Account to share the first verified review and help fellow students choose confidently.
                    </p>
                  </div>
                  {!previewMode && (
                    <Link
                      href={`${studentHref}#review`}
                      style={primaryBtnStyle}
                      className={`px-5 py-2.5 rounded-full text-xs font-bold shrink-0 text-center transition ${theme.primaryBtn}`}
                    >
                      Sign In &amp; Review →
                    </Link>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 8. NATIVE ACCESSIBLE FAQ ACCORDION */}
          <section
            id="faq"
            aria-labelledby="lib-faq-heading"
            className={`mwg-accordion max-w-4xl mx-auto px-4 sm:px-6 ${forceMobile ? "py-10" : "py-14 sm:py-20"} space-y-6`}
          >
            <div className="text-center space-y-2">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${theme.badge}`}>
                Got Questions?
              </span>
              <h2
                id="lib-faq-heading"
                className={`text-balance text-2xl sm:text-3xl font-black tracking-[-0.025em] ${theme.heading}`}
              >
                Frequently Asked Questions
              </h2>
            </div>
            <div className={`divide-y ${theme.border} border-y ${theme.border}`}>
              {faqItems.map((item, idx) => (
                <details key={item.q} open={idx === 0} className="group">
                  <summary className={`py-4 sm:py-5 px-2 text-left font-bold text-sm sm:text-[15px] ${theme.heading}`}>
                    <svg
                      className={`mwg-chevron ${theme.accentText}`}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                    <span>{item.q}</span>
                  </summary>
                  <div className={`pb-4 sm:pb-5 pl-[2rem] pr-2 text-xs sm:text-sm leading-relaxed text-pretty ${theme.muted}`}>
                    {item.a}
                  </div>
                </details>
              ))}
            </div>
          </section>

          {/* 9. FINAL CONVERSION CTA SECTION */}
          <section className={`max-w-6xl mx-auto px-4 sm:px-6 ${forceMobile ? "pb-10" : "pb-14 sm:pb-20"}`}>
            <div className="relative overflow-clip rounded-[36px] bg-slate-950 border border-white/10 px-6 py-12 sm:p-16 text-center shadow-2xl">
              <div className="max-w-2xl mx-auto space-y-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-200 border border-amber-400/30">
                  <span>🚀</span> Limited Cubicles Available
                </span>
                <h2 className={`${forceMobile ? "text-2xl" : "text-2xl sm:text-4xl"} font-black tracking-tight text-white`}>
                  Your Next 10-Hour Study Day Starts Here
                </h2>
                <p className="text-xs sm:text-base text-slate-300 leading-relaxed">
                  Walk in for a free tour of {library.name} or reserve your preferred cubicle online in 60 seconds.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
                  <Link
                    href={joinHref}
                    className="px-7 py-3.5 rounded-full text-sm font-extrabold bg-white hover:bg-slate-100 text-slate-950 shadow-md transition active:scale-[0.98] text-center"
                  >
                    {primaryCtaLabel}
                  </Link>
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-6 py-3.5 rounded-full text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition text-center"
                    >
                      Chat on WhatsApp
                    </a>
                  )}
                  {telHref && (
                    <a
                      href={telHref}
                      className="px-6 py-3.5 rounded-full text-sm font-bold bg-white/10 hover:bg-white/15 text-white border border-white/25 transition inline-flex items-center justify-center gap-1.5"
                    >
                      <IconPhone className="w-4 h-4 shrink-0" />
                      <span>Call Desk</span>
                    </a>
                  )}
                  {landlineHref && library.phone && landlineDisplay !== library.phone && (
                    <a
                      href={landlineHref}
                      className="px-6 py-3.5 rounded-full text-sm font-bold bg-white/10 hover:bg-white/15 text-white border border-white/25 transition inline-flex items-center justify-center gap-1.5"
                    >
                      <span>☎️</span>
                      <span>Call Landline</span>
                    </a>
                  )}
                </div>

                <p className="text-[11px] text-slate-400 pt-1">
                  Instant seat confirmation • Zero hidden charges • Digital fee receipts
                </p>
              </div>
            </div>
          </section>
        </main>
      </div>

      {/* Clean Public Footer */}
      <footer className={`border-t ${theme.border} py-6 px-4 text-xs ${theme.muted}`}>
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center">
          <div>
            © {new Date().getFullYear()} {library.name} • Powered by{" "}
            <a href="https://www.karopadhai.com" className={`font-bold ${theme.accentText} hover:underline`}>
              KaroPadhai
            </a>
          </div>
          <SocialIconsRow
            links={{
              ...(config.social_links || {}),
              whatsapp: waHref,
            }}
            size="sm"
          />
          <div className="flex items-center gap-4">
            <Link href={studentHref} className="hover:underline">
              Student Portal
            </Link>
            <Link href={deskHref} className="hover:underline">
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
            className="flex-1 min-h-[44px] rounded-xl bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <span>📞</span> Call
          </a>
        )}
        {waHref && (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <span>💬</span> WhatsApp
          </a>
        )}
        <Link
          href={joinHref}
          style={primaryBtnStyle}
          className={`flex-[1.3] min-h-[44px] rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 ${theme.primaryBtn}`}
        >
          <span>🪑</span> Book Seat →
        </Link>
      </div>

      {/* Upgraded Lightbox Modal with Prev/Next & Counter */}
      {lightboxIndex !== null && (() => {
        const visiblePhotos = galleryPhotos.slice(0, 6);
        const currentPhoto = visiblePhotos[lightboxIndex] || visiblePhotos[0];
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${library.name} photo preview`}
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-white/15 text-white text-xs font-bold tabular-nums">
              {lightboxIndex + 1} / {visiblePhotos.length}
            </div>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close photo"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-lg flex items-center justify-center cursor-pointer"
            >
              ✕
            </button>
            {visiblePhotos.length > 1 && (
              <button
                type="button"
                aria-label="Previous photo"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex - 1 + visiblePhotos.length) % visiblePhotos.length);
                }}
                className="absolute left-3 sm:left-6 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-xl flex items-center justify-center cursor-pointer"
              >
                ‹
              </button>
            )}
            <img
              src={currentPhoto}
              alt={`${library.name} photo ${lightboxIndex + 1}`}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain"
            />
            {visiblePhotos.length > 1 && (
              <button
                type="button"
                aria-label="Next photo"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex + 1) % visiblePhotos.length);
                }}
                className="absolute right-3 sm:right-6 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-xl flex items-center justify-center cursor-pointer"
              >
                ›
              </button>
            )}
          </div>
        );
      })()}
    </div>
  );
}
