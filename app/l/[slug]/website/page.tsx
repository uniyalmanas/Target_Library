"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { WebsiteConfig, WebsiteTemplateId, ShiftConfig } from "@/lib/types";
import { DEFAULT_SHIFTS } from "@/lib/tenant";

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

export default function LibraryWebsiteBuilderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [libraryName, setLibraryName] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [shifts, setShifts] = useState<ShiftConfig[]>(DEFAULT_SHIFTS);

  const [templateId, setTemplateId] = useState<WebsiteTemplateId>("modern_minimal");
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
  const [photosText, setPhotosText] = useState("");
  const [googleMapsUrl, setGoogleMapsUrl] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [pinningGps, setPinningGps] = useState(false);
  const [showShiftPricing, setShowShiftPricing] = useState(true);

  useEffect(() => {
    fetch(`/api/libraries/${encodeURIComponent(slug)}/settings`, { credentials: "same-origin" })
      .then((r) => r.json())
      .then((data) => {
        if (data?.library) {
          setLibraryName(data.library.name || slug);
          setSubdomain(data.library.subdomain || "");
          if (!whatsappNumber && data.library.phone) {
            setWhatsappNumber(data.library.phone);
          }
        }
        if (data?.settings?.shifts_config?.length) {
          setShifts(data.settings.shifts_config);
        }
        const wc: WebsiteConfig | undefined = data?.settings?.website_config;
        if (wc) {
          if (wc.template_id) setTemplateId(wc.template_id);
          if (wc.target_students) setTargetStudents(wc.target_students);
          if (wc.selling_point) setSellingPoint(wc.selling_point);
          if (wc.primary_cta) setPrimaryCta(wc.primary_cta);
          if (wc.tagline) setTagline(wc.tagline);
          if (wc.about) setAbout(wc.about);
          if (wc.timings) setTimings(wc.timings);
          if (wc.landmark) setLandmark(wc.landmark);
          if (Array.isArray(wc.amenities) && wc.amenities.length > 0) setAmenities(wc.amenities);
          if (Array.isArray(wc.photos)) setPhotosText(wc.photos.join("\n"));
          if (wc.google_maps_url) setGoogleMapsUrl(wc.google_maps_url);
          if (wc.whatsapp_number) setWhatsappNumber(wc.whatsapp_number);
          if (typeof wc.latitude === "number") setLatitude(wc.latitude);
          if (typeof wc.longitude === "number") setLongitude(wc.longitude);
          if (typeof wc.show_shift_pricing === "boolean") setShowShiftPricing(wc.show_shift_pricing);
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    const photos = photosText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    const website_config: WebsiteConfig = {
      enabled: true,
      template_id: templateId,
      target_students: targetStudents,
      selling_point: sellingPoint,
      primary_cta: primaryCta,
      tagline: tagline.trim(),
      about: about.trim(),
      timings: timings.trim(),
      landmark: landmark.trim(),
      amenities,
      photos,
      google_maps_url: googleMapsUrl.trim(),
      whatsapp_number: whatsappNumber.trim(),
      latitude,
      longitude,
      show_shift_pricing: showShiftPricing,
    };

    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ website_config }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to save website settings");
      }
      setFeedback({
        type: "success",
        message: "Your library website is live! Click Preview Live Site to inspect it.",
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

  const platformDomain = process.env.NEXT_PUBLIC_PLATFORM_DOMAIN || "libraryos.in";
  const publicUrl = subdomain
    ? `https://${subdomain}.${platformDomain}`
    : `/l/${encodeURIComponent(slug)}/site`;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-panel-border pb-5">
        <div>
          <Link
            href={`/l/${encodeURIComponent(slug)}/settings`}
            className="text-xs font-semibold text-text-muted hover:text-text-main"
          >
            ← Back to Settings
          </Link>
          <h1 className="text-2xl font-black text-text-main mt-2">
            🎨 Library Site Studio
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Tap-pick your vibe, pin your GPS location, and publish {libraryName || slug}&apos;s website in 60 seconds.
          </p>
        </div>

        <Link
          href={`/l/${encodeURIComponent(slug)}/site`}
          target="_blank"
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition self-start sm:self-auto"
        >
          👁️ Preview Live Site ↗
        </Link>
      </div>

      {subdomain && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs">
            <span className="font-bold text-emerald-700 dark:text-emerald-300">
              Short Subdomain:
            </span>{" "}
            <span className="font-mono font-bold text-text-main">{publicUrl}</span>
          </div>
          <Link
            href={`/l/${encodeURIComponent(slug)}/settings`}
            className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 underline"
          >
            Manage Custom Domain / Subdomain
          </Link>
        </div>
      )}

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

      <form onSubmit={handleSave} className="space-y-6">
        {/* Step 1: Quick Tap-to-Pick Owner Interview */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-5">
          <h2 className="text-sm font-extrabold text-text-main">1. Quick Setup (Tap to Pick)</h2>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-text-muted">Who is your main student?</label>
            <div className="flex flex-wrap gap-2">
              {STUDENT_PRESETS.map((opt) => (
                <button
                  type="button"
                  key={opt}
                  onClick={() => setTargetStudents(opt)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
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

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-text-muted">What&apos;s your #1 selling point?</label>
            <div className="flex flex-wrap gap-2">
              {SELLING_POINT_PRESETS.map((opt) => (
                <button
                  type="button"
                  key={opt}
                  onClick={() => setSellingPoint(opt)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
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

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-text-muted">Primary button label for visitors</label>
            <div className="flex flex-wrap gap-2">
              {CTA_PRESETS.map((opt) => (
                <button
                  type="button"
                  key={opt}
                  onClick={() => setPrimaryCta(opt)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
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

        {/* Step 2: Color Mood Picker */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-text-main">2. Pick Your Color Mood</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {TEMPLATES.map((tpl) => (
              <button
                type="button"
                key={tpl.id}
                onClick={() => setTemplateId(tpl.id)}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  templateId === tpl.id
                    ? "border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/30"
                    : "border-panel-border bg-background hover:bg-neutral-500/5"
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className={`w-3.5 h-3.5 rounded-full ${tpl.swatch}`} />
                  <span className="font-bold text-xs text-text-main">{tpl.name}</span>
                </div>
                <p className="text-[11px] text-text-muted">{tpl.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Geolocation, Story & Contact */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-text-main">3. Geolocation, Story &amp; Contact</h2>
            <button
              type="button"
              onClick={handlePinGps}
              disabled={pinningGps}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              {pinningGps ? "Reading GPS..." : "📍 Pin My Current Location"}
            </button>
          </div>

          {latitude !== null && longitude !== null && (
            <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">
              Pinned Coordinates: {latitude}, {longitude} (live map &amp; distance calculator enabled)
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Peaceful AC Study Hall for UPSC, SSC & NEET"
                className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-sm text-text-main"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Opening Timings</label>
              <input
                type="text"
                value={timings}
                onChange={(e) => setTimings(e.target.value)}
                placeholder="Open Daily • 6:00 AM – 12:00 AM"
                className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-sm text-text-main"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Nearby Landmark</label>
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="e.g. 2 min walk from Clock Tower"
                className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-sm text-text-main"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">WhatsApp Inquiry Number</label>
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-sm text-text-main"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-muted mb-1">Google Maps Link</label>
            <input
              type="url"
              value={googleMapsUrl}
              onChange={(e) => setGoogleMapsUrl(e.target.value)}
              placeholder="https://maps.google.com/..."
              className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-sm text-text-main"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-muted mb-1">About Your Library</label>
            <textarea
              rows={3}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="Describe your seating comfort, silent environment, location landmarks, etc."
              className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-sm text-text-main"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-text-main cursor-pointer">
            <input
              type="checkbox"
              checked={showShiftPricing}
              onChange={(e) => setShowShiftPricing(e.target.checked)}
              className="rounded"
            />
            Show live shift timings, monthly pricing &amp; fee calculator ({shifts.length} shifts)
          </label>
        </div>

        {/* Step 4: Amenities */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-text-main">4. Facilities &amp; Amenities</h2>
          <div className="flex flex-wrap gap-2">
            {AMENITY_PRESETS.map((item) => {
              const active = amenities.includes(item);
              return (
                <button
                  type="button"
                  key={item}
                  onClick={() => toggleAmenity(item)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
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
        </div>

        {/* Step 5: Photos */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-text-main">5. Library Photos (Up to 8 Image URLs)</h2>
          <p className="text-[11px] text-text-muted">
            Paste one image URL per line.
          </p>
          <textarea
            rows={3}
            value={photosText}
            onChange={(e) => setPhotosText(e.target.value)}
            placeholder="https://example.com/hall-1.jpg&#10;https://example.com/study-desks.jpg"
            className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-xs font-mono text-text-main"
          />
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            {saving ? "Saving..." : "💾 Save & Publish Website"}
          </button>
        </div>
      </form>
    </div>
  );
}
