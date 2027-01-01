"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import PublicLibrarySite, { PRESET_HERO_BACKGROUNDS } from "@/components/PublicLibrarySite";
import {
  PremiumSeatTier,
  WebsiteConfig,
  WebsiteTemplateId,
  WebsiteTestimonial,
  WebsiteFaqItem,
  ShiftConfig,
} from "@/lib/types";
import { DEFAULT_SHIFTS } from "@/lib/tenant";

const LOGO_CRESTS = [
  { id: "crest_indigo", label: "Indigo Crest", icon: "🏛️", c1: "#4F46E5", c2: "#312E81" },
  { id: "crest_emerald", label: "Emerald Study", icon: "📚", c1: "#059669", c2: "#064E3B" },
  { id: "crest_amber", label: "Warm Gold", icon: "💡", c1: "#D97706", c2: "#78350F" },
  { id: "crest_rose", label: "Rose Academy", icon: "🎓", c1: "#E11D48", c2: "#881337" },
  { id: "crest_slate", label: "Obsidian Focus", icon: "⚡", c1: "#334155", c2: "#0F172A" },
  { id: "crest_violet", label: "Scholar Tome", icon: "📖", c1: "#7C3AED", c2: "#4C1D95" },
];

function buildCrestLogoDataUrl(icon: string, c1: string, c2: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="200" height="200" rx="44" fill="url(#g)"/><text x="50%" y="54%" font-size="96" text-anchor="middle" dominant-baseline="central">${icon}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const TEMPLATES: { id: WebsiteTemplateId; name: string; desc: string; swatch: string }[] = [
  { id: "modern_minimal", name: "Bold Indigo & Rose", desc: "Vibrant electric indigo + rose hero", swatch: "bg-indigo-600" },
  { id: "dark_focus", name: "Dark Focus + Lime", desc: "Midnight slate + neon lime CTA", swatch: "bg-lime-400" },
  { id: "warm_classic", name: "Warm Terracotta", desc: "Energetic orange, amber & cream", swatch: "bg-orange-600" },
  { id: "emerald_campus", name: "Teal & Emerald", desc: "Deep teal + fresh emerald accents", swatch: "bg-emerald-600" },
];

const STUDENT_PRESETS = [
  "UPSC & State PSC Aspirants",
  "SSC & Banking Aspirants",
  "NEET & JEE Students",
  "CA / CS / Law Students",
  "College & Mixed Learners",
];

const SELLING_POINT_PRESETS = [
  "100% Quiet AC Reading Hall",
  "24x7 Open Access",
  "Best Value Monthly Fees",
  "Ergonomic Desks & High-Speed Wi-Fi",
  "Separate Girls & Boys Zones",
];

const CTA_PRESETS = [
  "Book Seat Online →",
  "Book Free Trial Seat →",
  "Reserve Your Desk →",
];

const AMENITY_PRESETS = [
  "High-Speed Wi-Fi",
  "Air Conditioned",
  "Power Backup",
  "RO Drinking Water",
  "CCTV Security",
  "Ergonomic Desks",
  "Personal Lockers",
  "Separate Girls Zone",
  "Daily Newspapers",
  "24x7 Open",
];

async function compressImageToDataUrl(file: File, maxWidth = 960, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function LibraryWebsiteBuilderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("mobile");
  const [mobilePane, setMobilePane] = useState<"edit" | "preview">("edit");
  const [customAmenityInput, setCustomAmenityInput] = useState("");

  const [libraryName, setLibraryName] = useState("");
  const [libraryCity, setLibraryCity] = useState("India");
  const [libraryAddress, setLibraryAddress] = useState<string | null>(null);
  const [libraryPhone, setLibraryPhone] = useState<string | null>(null);
  const [libraryLogo, setLibraryLogo] = useState<string | null>(null);
  const [totalSeats, setTotalSeats] = useState<number>(60);
  const [subdomain, setSubdomain] = useState("");
  const [shifts, setShifts] = useState<ShiftConfig[]>(DEFAULT_SHIFTS);

  const [templateId, setTemplateId] = useState<WebsiteTemplateId>("modern_minimal");
  const [heroStyle, setHeroStyle] = useState<"gradient" | "photo">("photo");
  const [heroImage, setHeroImage] = useState<string>("");
  const [accentColor, setAccentColor] = useState<string>("");
  const [targetStudents, setTargetStudents] = useState(STUDENT_PRESETS[0]);
  const [sellingPoint, setSellingPoint] = useState(SELLING_POINT_PRESETS[0]);
  const [primaryCta, setPrimaryCta] = useState(CTA_PRESETS[0]);
  const [tagline, setTagline] = useState("");
  const [about, setAbout] = useState("");
  const [timings, setTimings] = useState("Open Daily • 6:00 AM – 12:00 AM");
  const [landmark, setLandmark] = useState("");
  const [amenities, setAmenities] = useState<string[]>([
    "High-Speed Wi-Fi",
    "Air Conditioned",
    "Power Backup",
    "RO Drinking Water",
    "CCTV Security",
  ]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoUrlInput, setPhotoUrlInput] = useState("");
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [testimonials, setTestimonials] = useState<WebsiteTestimonial[]>([]);
  const [faqs, setFaqs] = useState<WebsiteFaqItem[]>([]);
  const [googleMapsUrl, setGoogleMapsUrl] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [landlineNumber, setLandlineNumber] = useState("");
  const [socialInstagram, setSocialInstagram] = useState("");
  const [socialYoutube, setSocialYoutube] = useState("");
  const [socialFacebook, setSocialFacebook] = useState("");
  const [socialX, setSocialX] = useState("");
  const [socialLinkedin, setSocialLinkedin] = useState("");
  const [socialTelegram, setSocialTelegram] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [pinningGps, setPinningGps] = useState(false);
  const [showShiftPricing, setShowShiftPricing] = useState(true);
  const [showPremiumSeats, setShowPremiumSeats] = useState(false);
  const [premiumSeatsTitle, setPremiumSeatsTitle] = useState("Premium & VIP Seating");
  const [premiumSeats, setPremiumSeats] = useState<PremiumSeatTier[]>([]);

  useEffect(() => {
    fetch(`/api/libraries/${encodeURIComponent(slug)}/settings`, { credentials: "same-origin" })
      .then((r) => r.json())
      .then((data) => {
        if (data?.library) {
          setLibraryName(data.library.name || slug);
          setLibraryCity(data.library.city || "India");
          setLibraryAddress(data.library.address || null);
          setLibraryPhone(data.library.phone || null);
          setLibraryLogo(data.library.logo_url || null);
          setSubdomain(data.library.subdomain || "");
          if (data.library.phone) {
            setWhatsappNumber((prev) => prev || data.library.phone);
          }
        }
        if (data?.settings?.total_seats) setTotalSeats(data.settings.total_seats);
        if (data?.settings?.shifts_config?.length) {
          setShifts(data.settings.shifts_config);
        }
        const wc: WebsiteConfig | undefined = data?.settings?.website_config;
        if (wc) {
          if (wc.template_id) setTemplateId(wc.template_id);
          if (wc.hero_style) setHeroStyle(wc.hero_style);
          if (wc.hero_image) setHeroImage(wc.hero_image);
          if (wc.accent_color) setAccentColor(wc.accent_color);
          if (wc.target_students) setTargetStudents(wc.target_students);
          if (wc.selling_point) setSellingPoint(wc.selling_point);
          if (wc.primary_cta) setPrimaryCta(wc.primary_cta);
          if (wc.tagline) setTagline(wc.tagline);
          if (wc.about) setAbout(wc.about);
          if (wc.timings) setTimings(wc.timings);
          if (wc.landmark) setLandmark(wc.landmark);
          if (Array.isArray(wc.amenities) && wc.amenities.length > 0) setAmenities(wc.amenities);
          if (Array.isArray(wc.photos)) setPhotos(wc.photos.filter(Boolean));
          if (Array.isArray(wc.testimonials)) setTestimonials(wc.testimonials);
          if (Array.isArray(wc.faqs)) setFaqs(wc.faqs);
          if (wc.google_maps_url) setGoogleMapsUrl(wc.google_maps_url);
          if (wc.whatsapp_number) setWhatsappNumber(wc.whatsapp_number);
          if (wc.landline_number) setLandlineNumber(wc.landline_number);
          if (wc.social_links) {
            if (wc.social_links.instagram) setSocialInstagram(wc.social_links.instagram);
            if (wc.social_links.youtube) setSocialYoutube(wc.social_links.youtube);
            if (wc.social_links.facebook) setSocialFacebook(wc.social_links.facebook);
            if (wc.social_links.x) setSocialX(wc.social_links.x);
            if (wc.social_links.linkedin) setSocialLinkedin(wc.social_links.linkedin);
            if (wc.social_links.telegram) setSocialTelegram(wc.social_links.telegram);
          }
          if (typeof wc.latitude === "number") setLatitude(wc.latitude);
          if (typeof wc.longitude === "number") setLongitude(wc.longitude);
          if (typeof wc.show_shift_pricing === "boolean") setShowShiftPricing(wc.show_shift_pricing);
          if (typeof wc.show_premium_seats === "boolean") setShowPremiumSeats(wc.show_premium_seats);
          if (wc.premium_seats_title) setPremiumSeatsTitle(wc.premium_seats_title);
          if (Array.isArray(wc.premium_seats)) setPremiumSeats(wc.premium_seats);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [slug]);

  const toggleAmenity = (item: string) => {
    setAmenities((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const handlePhotoFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    setFeedback(null);
    try {
      const remaining = Math.max(0, 8 - photos.length);
      const picked = Array.from(files).slice(0, remaining);
      const compressed = await Promise.all(picked.map((f) => compressImageToDataUrl(f)));
      setPhotos((prev) => [...prev, ...compressed].slice(0, 8));
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to process image",
      });
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleAddPhotoUrl = () => {
    const url = photoUrlInput.trim();
    if (!url) return;
    setPhotos((prev) => [...prev, url].slice(0, 8));
    setPhotoUrlInput("");
  };

  const handlePinGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setFeedback({ type: "error", message: "Geolocation is not supported in this browser." });
      return;
    }
    setPinningGps(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);
        if (!googleMapsUrl.trim()) {
          setGoogleMapsUrl(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
        }
        setPinningGps(false);
        setFeedback({
          type: "success",
          message: `GPS pinned (${lat}, ${lng}). Click Save & Publish to update your live map!`,
        });
      },
      () => {
        setPinningGps(false);
        setFeedback({
          type: "error",
          message: "Could not read your GPS location. Please allow location permission.",
        });
      },
      { timeout: 8000 }
    );
  };

  const handleLogoFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const compressed = await compressImageToDataUrl(files[0], 320, 0.85);
      setLibraryLogo(compressed);
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to process logo image",
      });
    }
  };

  const handleHeroPhotoFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const compressed = await compressImageToDataUrl(files[0], 1400, 0.82);
      setHeroStyle("photo");
      setHeroImage(compressed);
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to process hero background image",
      });
    }
  };

  const liveConfig: WebsiteConfig = {
    enabled: true,
    template_id: templateId,
    hero_style: heroStyle,
    hero_image: heroStyle === "photo" ? heroImage.trim() || undefined : undefined,
    accent_color: accentColor.trim() || undefined,
    target_students: targetStudents,
    selling_point: sellingPoint,
    primary_cta: primaryCta,
    tagline: tagline.trim(),
    about: about.trim(),
    timings: timings.trim(),
    landmark: landmark.trim(),
    amenities,
    photos,
    testimonials: testimonials.filter((t) => t.name.trim() && t.quote.trim()),
    faqs: faqs.filter((f) => f.q.trim() && f.a.trim()),
    google_maps_url: googleMapsUrl.trim(),
    whatsapp_number: whatsappNumber.trim(),
    landline_number: landlineNumber.trim(),
    social_links: {
      instagram: socialInstagram.trim() || undefined,
      youtube: socialYoutube.trim() || undefined,
      facebook: socialFacebook.trim() || undefined,
      x: socialX.trim() || undefined,
      linkedin: socialLinkedin.trim() || undefined,
      telegram: socialTelegram.trim() || undefined,
    },
    latitude,
    longitude,
    show_shift_pricing: showShiftPricing,
    show_premium_seats: showPremiumSeats,
    premium_seats_title: premiumSeatsTitle.trim() || "Premium & VIP Seating",
    premium_seats: premiumSeats
      .filter((t) => t.name.trim() && Number(t.price) > 0)
      .map((t) => ({
        id: t.id,
        name: t.name.trim(),
        seat_range: t.seat_range?.trim() || undefined,
        price: Number(t.price),
        description: t.description?.trim() || undefined,
        badge: t.badge?.trim() || undefined,
      })),
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          logo_url: libraryLogo,
          website_config: liveConfig,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to save website settings");
      }
      setFeedback({
        type: "success",
        message: "Your library website is live! Share the link with your students.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save website settings",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-sm text-text-muted">Loading Library Site Studio...</div>;
  }

  const platformDomain = process.env.NEXT_PUBLIC_PLATFORM_DOMAIN || "karopadhai.com";
  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/l/${encodeURIComponent(slug)}/site`
      : subdomain
      ? `https://${subdomain}.${platformDomain}`
      : `/l/${encodeURIComponent(slug)}/site`;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Studio Header + 1-Click Share Kit */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-panel-border pb-5">
        <div>
          <Link
            href={`/l/${encodeURIComponent(slug)}/settings`}
            className="text-xs font-semibold text-text-muted hover:text-text-main"
          >
            ← Back to Settings
          </Link>
          <h1 className="text-2xl font-black text-text-main mt-1.5">
            🎨 Library Site Studio
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Customize {libraryName || slug}&apos;s public website with live split-screen preview &amp; 1-click sharing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="px-3.5 py-2 rounded-xl bg-card-bg border border-panel-border text-xs font-bold text-text-main hover:bg-neutral-500/10 transition cursor-pointer"
          >
            {copiedLink ? "✓ Copied!" : "📋 Copy Site Link"}
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `Check out ${libraryName || slug} online — see facilities, timings, and book your seat: ${shareUrl}`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
          >
            💬 Share on WhatsApp
          </a>
          <Link
            href={`/l/${encodeURIComponent(slug)}/site`}
            target="_blank"
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition"
          >
            👁️ Open Live Site ↗
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold border ${
            feedback.type === "error"
              ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
              : "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Mobile-only Edit vs Live Preview Switcher */}
      <div className="xl:hidden sticky top-14 z-30 bg-card-bg/95 backdrop-blur-md border border-panel-border rounded-2xl p-1.5 grid grid-cols-2 gap-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setMobilePane("edit")}
          className={`py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
            mobilePane === "edit"
              ? "bg-rose-600 text-white shadow-xs"
              : "text-text-muted hover:text-text-main"
          }`}
        >
          ✏️ Edit Website
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("preview")}
          className={`py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
            mobilePane === "preview"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-text-muted hover:text-text-main"
          }`}
        >
          👁️ Live Preview
        </button>
      </div>

      {/* Split Screen: Editor Left + Live Preview Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSave}
          className={`xl:col-span-6 space-y-5 ${mobilePane === "preview" ? "hidden xl:block" : ""}`}
        >
          {/* 1. Quick Tap-to-Pick Owner Interview */}
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-extrabold text-text-main">1. Quick Setup (Tap to Pick)</h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-muted">Who is your main student?</label>
              <div className="flex flex-wrap gap-1.5">
                {STUDENT_PRESETS.map((opt) => (
                  <button
                    type="button"
                    key={opt}
                    onClick={() => setTargetStudents(opt)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      targetStudents === opt
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-background border-panel-border text-text-muted hover:text-text-main"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-muted">#1 Selling Point</label>
              <div className="flex flex-wrap gap-1.5">
                {SELLING_POINT_PRESETS.map((opt) => (
                  <button
                    type="button"
                    key={opt}
                    onClick={() => setSellingPoint(opt)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      sellingPoint === opt
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-background border-panel-border text-text-muted hover:text-text-main"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-muted">Primary Button Label</label>
              <div className="flex flex-wrap gap-1.5">
                {CTA_PRESETS.map((opt) => (
                  <button
                    type="button"
                    key={opt}
                    onClick={() => setPrimaryCta(opt)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      primaryCta === opt
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-background border-panel-border text-text-muted hover:text-text-main"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Brand Logo, Color Mood & Hero Background */}
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-5">
            <h2 className="text-sm font-extrabold text-text-main">2. Library Logo, Theme &amp; Hero Background</h2>

            {/* Library Logo Picker */}
            <div className="space-y-2.5 pb-4 border-b border-panel-border">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-text-muted">Library Logo / Crest</span>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer transition">
                    Upload Logo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleLogoFile(e.target.files)}
                    />
                  </label>
                  {libraryLogo && (
                    <button
                      type="button"
                      onClick={() => setLibraryLogo(null)}
                      className="px-2.5 py-1.5 rounded-xl border border-panel-border text-[11px] font-semibold text-text-muted hover:text-rose-500 cursor-pointer"
                    >
                      Use Initials
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="w-12 h-12 rounded-2xl border border-panel-border overflow-hidden flex items-center justify-center bg-indigo-600 text-white font-black text-sm shrink-0">
                  {libraryLogo ? (
                    <img src={libraryLogo} alt="Library logo" className="w-full h-full object-cover" />
                  ) : (
                    (libraryName || slug).slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LOGO_CRESTS.map((crest) => {
                    const url = buildCrestLogoDataUrl(crest.icon, crest.c1, crest.c2);
                    return (
                      <button
                        type="button"
                        key={crest.id}
                        title={crest.label}
                        onClick={() => setLibraryLogo(url)}
                        className={`w-10 h-10 rounded-xl overflow-hidden border transition cursor-pointer ${
                          libraryLogo === url
                            ? "border-indigo-500 ring-2 ring-indigo-500/40 scale-105"
                            : "border-panel-border hover:scale-105"
                        }`}
                      >
                        <img src={url} alt={crest.label} className="w-full h-full object-cover" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Color Theme Picker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {TEMPLATES.map((tpl) => (
                <button
                  type="button"
                  key={tpl.id}
                  onClick={() => setTemplateId(tpl.id)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    templateId === tpl.id
                      ? "border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/30"
                      : "border-panel-border bg-background hover:bg-neutral-500/5"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={`w-3 h-3 rounded-full ${tpl.swatch}`} />
                    <span className="font-bold text-xs text-text-main">{tpl.name}</span>
                  </div>
                  <p className="text-[11px] text-text-muted">{tpl.desc}</p>
                </button>
              ))}
            </div>

            {/* Hero Background Image Presets + Custom Office Photo Upload */}
            <div className="space-y-2.5 pt-2 border-t border-panel-border">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-text-muted">Hero Background Style</span>
                <div className="flex items-center gap-2 flex-wrap">
                  <label className="px-3 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer transition">
                    📷 Upload Office Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleHeroPhotoFile(e.target.files)}
                    />
                  </label>
                  <label className="text-xs font-semibold text-text-muted">Accent:</label>
                  <input
                    type="color"
                    value={accentColor || "#4f46e5"}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border border-panel-border"
                  />
                  {accentColor && (
                    <button
                      type="button"
                      onClick={() => setAccentColor("")}
                      className="text-[10px] text-text-muted hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {photos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeroStyle("photo");
                      setHeroImage("");
                    }}
                    className={`group rounded-xl overflow-hidden border text-left transition cursor-pointer ${
                      heroStyle === "photo" && (!heroImage || heroImage === "/images/hero-modern-hall.jpg")
                        ? "border-indigo-500 ring-2 ring-indigo-500/40"
                        : "border-panel-border hover:border-indigo-400/50"
                    }`}
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden bg-slate-900">
                      <img
                        src={photos[0]}
                        alt="Own library photo"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="px-2 py-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 truncate bg-background">
                      My Library Photo
                    </div>
                  </button>
                )}

                {PRESET_HERO_BACKGROUNDS.map((bg) => {
                  const selected = heroStyle === "photo" && heroImage === bg.url;
                  return (
                    <button
                      type="button"
                      key={bg.id}
                      onClick={() => {
                        setHeroStyle("photo");
                        setHeroImage(bg.url);
                      }}
                      className={`group rounded-xl overflow-hidden border text-left transition cursor-pointer ${
                        selected
                          ? "border-indigo-500 ring-2 ring-indigo-500/40"
                          : "border-panel-border hover:border-indigo-400/50"
                      }`}
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden bg-slate-900">
                        <img
                          src={bg.url}
                          alt={bg.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </div>
                      <div className="px-2 py-1.5 text-[10px] font-bold text-text-main truncate bg-background">
                        {bg.label}
                      </div>
                    </button>
                  );
                })}

                {heroStyle === "photo" &&
                  heroImage &&
                  !PRESET_HERO_BACKGROUNDS.some((b) => b.url === heroImage) && (
                    <div className="rounded-xl overflow-hidden border border-indigo-500 ring-2 ring-indigo-500/40 text-left">
                      <div className="aspect-[16/10] w-full overflow-hidden bg-slate-900">
                        <img src={heroImage} alt="Custom office hero" className="w-full h-full object-cover" />
                      </div>
                      <div className="px-2 py-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 truncate bg-background">
                        Your Office Photo
                      </div>
                    </div>
                  )}

                <button
                  type="button"
                  onClick={() => {
                    setHeroStyle("gradient");
                    setHeroImage("");
                  }}
                  className={`rounded-xl overflow-hidden border text-left transition cursor-pointer flex flex-col justify-between ${
                    heroStyle === "gradient"
                      ? "border-indigo-500 ring-2 ring-indigo-500/40"
                      : "border-panel-border hover:border-indigo-400/50"
                  }`}
                >
                  <div className="aspect-[16/10] w-full bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center text-[10px] font-bold text-white/80">
                    Gradient
                  </div>
                  <div className="px-2 py-1.5 text-[10px] font-bold text-text-main truncate bg-background">
                    Clean Minimal
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* 3. Direct Photo Upload + URL */}
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-extrabold text-text-main">3. Library Gallery ({photos.length}/8)</h2>
              <div className="flex items-center gap-2">
                {photos.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setPhotos(PRESET_HERO_BACKGROUNDS.map((b) => b.url))}
                    className="px-3 py-1.5 rounded-xl border border-panel-border bg-background hover:bg-neutral-500/10 text-[11px] font-bold text-text-main cursor-pointer transition"
                  >
                    + Load 3 Presets
                  </button>
                )}
                <label className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition">
                  {uploadingPhotos ? "Compressing..." : "📷 Upload Photos"}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handlePhotoFiles(e.target.files)}
                  />
                </label>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                placeholder="Or paste an image URL..."
                className="flex-1 px-3 py-1.5 rounded-xl bg-background border border-panel-border text-xs text-text-main"
              />
              <button
                type="button"
                onClick={handleAddPhotoUrl}
                className="px-3 py-1.5 rounded-xl bg-card-bg border border-panel-border text-xs font-bold text-text-main hover:bg-neutral-500/10 cursor-pointer"
              >
                + Add
              </button>
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
                {photos.map((src, idx) => (
                  <div key={`${src.slice(0, 24)}-${idx}`} className="relative group rounded-xl overflow-hidden border border-panel-border aspect-video bg-background">
                    <img src={src} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white text-[10px] font-bold flex items-center justify-center cursor-pointer"
                      title="Remove photo"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Geolocation, Story & Contact */}
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-text-main">4. Geolocation, Story &amp; Contact</h2>
              <button
                type="button"
                onClick={handlePinGps}
                disabled={pinningGps}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 self-start sm:self-auto"
              >
                {pinningGps ? "Reading GPS..." : "📍 Pin My Current Location"}
              </button>
            </div>

            {latitude !== null && longitude !== null && (
              <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-1.5">
                GPS Pinned: {latitude}, {longitude}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1">Tagline</label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Peaceful AC Study Hall for UPSC & NEET"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1">Opening Timings</label>
                <input
                  type="text"
                  value={timings}
                  onChange={(e) => setTimings(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1">Nearby Landmark</label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="2 min walk from Clock Tower"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1">WhatsApp Number</label>
                <input
                  type="text"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1">Landline Number (Optional)</label>
                <input
                  type="text"
                  value={landlineNumber}
                  onChange={(e) => setLandlineNumber(e.target.value)}
                  placeholder="e.g. 0135-4158646"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-panel-border space-y-2.5">
              <div className="text-xs font-bold text-text-main">Social Media Links (Optional)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={socialInstagram}
                  onChange={(e) => setSocialInstagram(e.target.value)}
                  placeholder="Instagram URL (e.g. instagram.com/...)"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
                <input
                  type="text"
                  value={socialYoutube}
                  onChange={(e) => setSocialYoutube(e.target.value)}
                  placeholder="YouTube URL (e.g. youtube.com/@...)"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
                <input
                  type="text"
                  value={socialFacebook}
                  onChange={(e) => setSocialFacebook(e.target.value)}
                  placeholder="Facebook URL"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
                <input
                  type="text"
                  value={socialX}
                  onChange={(e) => setSocialX(e.target.value)}
                  placeholder="X (Twitter) URL"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
                <input
                  type="text"
                  value={socialLinkedin}
                  onChange={(e) => setSocialLinkedin(e.target.value)}
                  placeholder="LinkedIn URL"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
                <input
                  type="text"
                  value={socialTelegram}
                  onChange={(e) => setSocialTelegram(e.target.value)}
                  placeholder="Telegram Channel / Group URL"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">About Your Library</label>
              <textarea
                rows={2}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Describe your seating comfort, silent environment, etc."
                className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs text-text-main"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-text-main cursor-pointer">
              <input
                type="checkbox"
                checked={showShiftPricing}
                onChange={(e) => setShowShiftPricing(e.target.checked)}
                className="rounded"
              />
              Show shift pricing &amp; fee calculator ({shifts.length} shifts)
            </label>

            {/* Premium / VIP Seats Pricing (Universal for Normal & 1-N Per-Hall Libraries) */}
            <div className="pt-3 border-t border-panel-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-bold text-text-main cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPremiumSeats}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setShowPremiumSeats(checked);
                      if (checked && premiumSeats.length === 0) {
                        setPremiumSeats([
                          {
                            id: `prem-${Date.now()}`,
                            name: "Premium Cabin Seat",
                            seat_range: "",
                            price: 1500,
                            description: "Extra-wide desk, dedicated locker & individual power socket",
                            badge: "VIP Seating",
                          },
                        ]);
                      }
                    }}
                    className="rounded"
                  />
                  <span>⭐ Show Premium / VIP Seats Pricing</span>
                </label>
                <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                  Works for Normal &amp; 1-N Hall libraries
                </span>
              </div>

              {showPremiumSeats && (
                <div className="space-y-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-muted mb-1">
                      Premium Section Heading
                    </label>
                    <input
                      type="text"
                      value={premiumSeatsTitle}
                      onChange={(e) => setPremiumSeatsTitle(e.target.value)}
                      placeholder="e.g. Premium & VIP Seating"
                      className="w-full px-3 py-1.5 rounded-xl bg-background border border-panel-border text-xs text-text-main"
                    />
                  </div>

                  <div className="space-y-2.5">
                    {premiumSeats.map((tier, idx) => (
                      <div
                        key={tier.id}
                        className="p-3 rounded-xl bg-background border border-panel-border space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400">
                            Premium Tier #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPremiumSeats((prev) => prev.filter((p) => p.id !== tier.id))
                            }
                            className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={tier.name}
                            onChange={(e) =>
                              setPremiumSeats((prev) =>
                                prev.map((p) =>
                                  p.id === tier.id ? { ...p, name: e.target.value } : p
                                )
                              )
                            }
                            placeholder="Seat Type (e.g. VIP Cabin / AC Hall)"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main"
                          />
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-text-muted">₹</span>
                            <input
                              type="number"
                              min={0}
                              value={tier.price || ""}
                              onChange={(e) =>
                                setPremiumSeats((prev) =>
                                  prev.map((p) =>
                                    p.id === tier.id
                                      ? { ...p, price: Number(e.target.value) || 0 }
                                      : p
                                  )
                                )
                              }
                              placeholder="Monthly Price"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main font-mono"
                            />
                            <span className="text-[11px] text-text-muted shrink-0">/mo</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={tier.seat_range || ""}
                            onChange={(e) =>
                              setPremiumSeats((prev) =>
                                prev.map((p) =>
                                  p.id === tier.id ? { ...p, seat_range: e.target.value } : p
                                )
                              )
                            }
                            placeholder="Seat Range / Hall (e.g. Seats 1–20 or Hall B)"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main"
                          />
                          <input
                            type="text"
                            value={tier.badge || ""}
                            onChange={(e) =>
                              setPremiumSeats((prev) =>
                                prev.map((p) =>
                                  p.id === tier.id ? { ...p, badge: e.target.value } : p
                                )
                              )
                            }
                            placeholder="Badge (optional, e.g. Limited Seats)"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main"
                          />
                        </div>
                        <input
                          type="text"
                          value={tier.description || ""}
                          onChange={(e) =>
                            setPremiumSeats((prev) =>
                              prev.map((p) =>
                                p.id === tier.id ? { ...p, description: e.target.value } : p
                              )
                            )
                          }
                          placeholder="Perks (e.g. Extra-wide desk, locker, footrest & power socket)"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPremiumSeats((prev) => [
                          ...prev,
                          {
                            id: `prem-${Date.now()}-${prev.length}`,
                            name: "",
                            seat_range: "",
                            price: 1500,
                            description: "",
                            badge: "Premium",
                          },
                        ])
                      }
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold transition cursor-pointer"
                    >
                      + Add Premium Seat Tier
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 5. Amenities */}
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-text-main">5. Facilities &amp; Amenities</h2>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set([...AMENITY_PRESETS, ...amenities])).map((item) => {
                const active = amenities.includes(item);
                return (
                  <button
                    type="button"
                    key={item}
                    onClick={() => toggleAmenity(item)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                        : "bg-background border-panel-border text-text-muted hover:text-text-main"
                    }`}
                  >
                    {active ? "✓ " : "+ "}
                    {item}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={customAmenityInput}
                onChange={(e) => setCustomAmenityInput(e.target.value)}
                placeholder="Add custom facility (e.g. Silent Pod, Parking)"
                className="flex-1 px-3 py-1.5 rounded-xl bg-background border border-panel-border text-xs text-text-main"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = customAmenityInput.trim();
                  if (!clean) return;
                  if (!amenities.includes(clean)) {
                    setAmenities((prev) => [...prev, clean]);
                  }
                  setCustomAmenityInput("");
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                + Add
              </button>
            </div>
          </div>

          {/* 6. Student Testimonials */}
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-text-main">6. Student Testimonials</h2>
              <button
                type="button"
                onClick={() =>
                  setTestimonials((prev) => [...prev, { name: "", exam: "", quote: "" }])
                }
                className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                + Add Review
              </button>
            </div>
            {testimonials.map((t, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-background border border-panel-border space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={t.name}
                    onChange={(e) =>
                      setTestimonials((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                      )
                    }
                    placeholder="Student Name"
                    className="px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main"
                  />
                  <input
                    type="text"
                    value={t.exam}
                    onChange={(e) =>
                      setTestimonials((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, exam: e.target.value } : item))
                      )
                    }
                    placeholder="Exam (e.g. UPSC / NEET)"
                    className="px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={t.quote}
                    onChange={(e) =>
                      setTestimonials((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, quote: e.target.value } : item))
                      )
                    }
                    placeholder="What they loved about your library..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main"
                  />
                  <button
                    type="button"
                    onClick={() => setTestimonials((prev) => prev.filter((_, i) => i !== idx))}
                    className="px-2.5 py-1 rounded-lg text-xs text-rose-500 font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* 7. Custom FAQs */}
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-text-main">7. Custom FAQs (Optional)</h2>
              <button
                type="button"
                onClick={() => setFaqs((prev) => [...prev, { q: "", a: "" }])}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                + Add FAQ
              </button>
            </div>
            {faqs.map((f, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-background border border-panel-border space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={f.q}
                    onChange={(e) =>
                      setFaqs((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, q: e.target.value } : item))
                      )
                    }
                    placeholder="Question (e.g. Is lunch/tiffin allowed?)"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main"
                  />
                  <button
                    type="button"
                    onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}
                    className="px-2.5 py-1 rounded-lg text-xs text-rose-500 font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <input
                  type="text"
                  value={f.a}
                  onChange={(e) =>
                    setFaqs((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, a: e.target.value } : item))
                    )
                  }
                  placeholder="Answer..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-card-bg border border-panel-border text-xs text-text-main"
                />
              </div>
            ))}
          </div>

          <div className="sticky bottom-3 z-20 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-lg transition cursor-pointer disabled:opacity-50"
            >
              {saving ? "Publishing..." : "💾 Save & Publish Website"}
            </button>
          </div>
        </form>

        {/* Live Split-Screen Preview */}
        <div
          className={`xl:col-span-6 xl:sticky xl:top-20 space-y-3 ${
            mobilePane === "edit" ? "hidden xl:block" : ""
          }`}
        >
          <div className="flex items-center justify-between bg-card-bg border border-panel-border rounded-2xl px-4 py-2.5">
            <span className="text-xs font-extrabold text-text-main">
              👁️ Live Preview (Updates Instantly)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  previewDevice === "mobile"
                    ? "bg-indigo-600 text-white"
                    : "bg-background text-text-muted"
                }`}
              >
                📱 Mobile
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  previewDevice === "desktop"
                    ? "bg-indigo-600 text-white"
                    : "bg-background text-text-muted"
                }`}
              >
                🖥️ Desktop
              </button>
            </div>
          </div>

          <div className="border-2 border-panel-border rounded-3xl overflow-hidden bg-slate-100 dark:bg-neutral-900 shadow-xl flex justify-center">
            <div
              className={`max-h-[78vh] overflow-y-auto transition-all ${
                previewDevice === "mobile"
                  ? "w-full max-w-[375px] my-3 rounded-2xl border border-panel-border shadow-md overflow-x-hidden"
                  : "w-full"
              }`}
            >
              <PublicLibrarySite
                library={{
                  name: libraryName || slug,
                  slug,
                  city: libraryCity,
                  address: libraryAddress,
                  phone: libraryPhone,
                  logo_url: libraryLogo,
                }}
                totalSeats={totalSeats}
                shifts={shifts}
                config={liveConfig}
                previewMode
                forceMobile={previewDevice === "mobile"}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
