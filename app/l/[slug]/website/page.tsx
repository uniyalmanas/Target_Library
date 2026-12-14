"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { WebsiteConfig, WebsiteTemplateId, ShiftConfig } from "@/lib/types";
import { DEFAULT_SHIFTS } from "@/lib/tenant";

const TEMPLATES: { id: WebsiteTemplateId; name: string; desc: string; swatch: string }[] = [
  { id: "modern_minimal", name: "Modern Minimal", desc: "Crisp white & rose editorial", swatch: "bg-rose-600" },
  { id: "dark_focus", name: "Dark Focus", desc: "Obsidian & indigo night study", swatch: "bg-indigo-600" },
  { id: "warm_classic", name: "Warm Classic", desc: "Cream & amber reading hall", swatch: "bg-amber-600" },
  { id: "emerald_campus", name: "Emerald Campus", desc: "Fresh emerald & clean layout", swatch: "bg-emerald-600" },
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
  const [tagline, setTagline] = useState("");
  const [about, setAbout] = useState("");
  const [timings, setTimings] = useState("Open Daily • 6:00 AM – 12:00 AM");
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
          if (wc.tagline) setTagline(wc.tagline);
          if (wc.about) setAbout(wc.about);
          if (wc.timings) setTimings(wc.timings);
          if (Array.isArray(wc.amenities) && wc.amenities.length > 0) setAmenities(wc.amenities);
          if (Array.isArray(wc.photos)) setPhotosText(wc.photos.join("\n"));
          if (wc.google_maps_url) setGoogleMapsUrl(wc.google_maps_url);
          if (wc.whatsapp_number) setWhatsappNumber(wc.whatsapp_number);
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
      tagline: tagline.trim(),
      about: about.trim(),
      timings: timings.trim(),
      amenities,
      photos,
      google_maps_url: googleMapsUrl.trim(),
      whatsapp_number: whatsappNumber.trim(),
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
        message: "Website design & details saved! Your public site is live.",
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
    return <div className="p-12 text-center text-sm text-text-muted">Loading website builder...</div>;
  }

  const platformDomain = process.env.NEXT_PUBLIC_PLATFORM_DOMAIN || "libraryos.in";
  const publicUrl = subdomain
    ? `https://${subdomain}.${platformDomain}`
    : `/l/${encodeURIComponent(slug)}/site`;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-panel-border pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href={`/l/${encodeURIComponent(slug)}/settings`}
              className="text-xs font-semibold text-text-muted hover:text-text-main"
            >
              ← Back to Settings
            </Link>
          </div>
          <h1 className="text-2xl font-black text-text-main mt-2">
            🌐 Public Website Builder
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Customize {libraryName || slug}&apos;s public landing page, photos, amenities, and template design.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/l/${encodeURIComponent(slug)}/site`}
            target="_blank"
            className="px-4 py-2 rounded-xl bg-card-bg border border-panel-border text-xs font-bold text-text-main hover:bg-neutral-500/10 transition"
          >
            👁️ Preview Live Site ↗
          </Link>
        </div>
      </div>

      {subdomain && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs">
            <span className="font-bold text-emerald-700 dark:text-emerald-300">
              Your Short Subdomain:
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
        {/* Template Picker */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-text-main">1. Choose Page Design Template</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {TEMPLATES.map((tpl) => (
              <button
                type="button"
                key={tpl.id}
                onClick={() => setTemplateId(tpl.id)}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  templateId === tpl.id
                    ? "border-rose-500 bg-rose-500/10 ring-2 ring-rose-500/30"
                    : "border-panel-border bg-background hover:bg-neutral-500/5"
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className={`w-3 h-3 rounded-full ${tpl.swatch}`} />
                  <span className="font-bold text-xs text-text-main">{tpl.name}</span>
                </div>
                <p className="text-[11px] text-text-muted">{tpl.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Copy & Details */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-extrabold text-text-main">2. Library Story & Contact</h2>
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
              <label className="block text-xs font-semibold text-text-muted mb-1">WhatsApp Inquiry Number</label>
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full px-3 py-2 rounded-xl bg-background border border-panel-border text-sm text-text-main"
              />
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
            Show live shift timings & monthly pricing ({shifts.length} shifts) on public website
          </label>
        </div>

        {/* Amenities */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-text-main">3. Facilities & Amenities</h2>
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

        {/* Photos */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-text-main">4. Library Photos (Image URLs)</h2>
          <p className="text-[11px] text-text-muted">
            Paste one image URL per line (e.g., Google Drive direct image link, Cloudinary, or Supabase Storage URL).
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
            className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            {saving ? "Saving..." : "💾 Save & Publish Website"}
          </button>
        </div>
      </form>
    </div>
  );
}
