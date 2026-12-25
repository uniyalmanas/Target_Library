"use client";

import React from "react";
import LibraryLogo from "@/lib/LibraryLogo";

export interface PresetEmblem {
  id: string;
  label: string;
  icon: string;
  gradient: string[];
}

export interface MonogramPalette {
  id: string;
  name: string;
  from: string;
  to: string;
}

interface BrandingTabProps {
  slug: string;
  logoUrl: string;
  setLogoUrl: (val: string) => void;
  libraryLogoUrl?: string | null;
  name: string;
  libraryName: string;
  city: string;
  saving: boolean;
  logoUploadLoading: boolean;
  customInitials: string;
  setCustomInitials: (val: string) => void;
  selectedPalette: string;
  setSelectedPalette: (val: string) => void;
  presetEmblems: PresetEmblem[];
  monogramPalettes: MonogramPalette[];
  handleSave: () => void;
  handleRemoveLogo: () => void;
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleSelectPreset: (emblem: PresetEmblem) => void;
  handleApplyMonogram: () => void;
}

export default function BrandingTab({
  slug,
  logoUrl,
  setLogoUrl,
  libraryLogoUrl,
  name,
  libraryName,
  city,
  saving,
  logoUploadLoading,
  customInitials,
  setCustomInitials,
  selectedPalette,
  setSelectedPalette,
  presetEmblems,
  monogramPalettes,
  handleSave,
  handleRemoveLogo,
  handleFileUpload,
  handleSelectPreset,
  handleApplyMonogram,
}: BrandingTabProps) {
  return (
    <div className="space-y-6">
      {/* Active Logo Hero Card */}
      <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-panel-border pb-5">
          <div className="flex items-center gap-4">
            <div className="relative p-1 rounded-2xl bg-neutral-500/5 border border-panel-border shadow-inner">
              <LibraryLogo
                slug={slug}
                logoUrl={logoUrl || libraryLogoUrl}
                name={name || libraryName}
                size="xl"
                className="shadow-sm"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold tracking-tight">Active Library Logo</h2>
                {logoUrl ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Custom Logo Active
                  </span>
                ) : slug === "target-library" ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                    Target Library Default
                  </span>
                ) : (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                    Default Monogram Active
                  </span>
                )}
              </div>
              <p className="text-xs text-text-muted mt-1">
                {logoUrl
                  ? "Your library has a dedicated custom logo configured."
                  : slug === "target-library"
                  ? "Currently displaying Target Library's original emblem."
                  : "Isolated instance: currently using your clean library initials monogram (Target Library logo is removed)."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {logoUrl && (
              <button
                type="button"
                onClick={handleRemoveLogo}
                className="px-3.5 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-500/20 transition cursor-pointer flex items-center gap-1.5"
              >
                <span>🗑️</span> Remove / Reset Logo
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition active:scale-95 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
            >
              <span>💾</span> Save Logo
            </button>
          </div>
        </div>

        {/* Logo Selection Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6">
          {/* Method 1: Upload Image File */}
          <div className="bg-background border border-panel-border rounded-2xl p-5 space-y-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">📁</span>
                <h3 className="font-extrabold text-sm text-text-main">Method 1: Upload Your Image</h3>
              </div>
              <p className="text-xs text-text-muted leading-relaxed mb-4">
                Upload your official logo (PNG, JPG, SVG, WebP). It is automatically compressed to high-speed WebP and saved directly into your library profile.
              </p>

              <label className="border-2 border-dashed border-panel-border hover:border-rose-500/50 bg-neutral-500/5 hover:bg-rose-500/5 rounded-2xl p-6 text-center cursor-pointer flex flex-col items-center justify-center gap-2 transition group">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                {logoUploadLoading ? (
                  <div className="w-6 h-6 border-2 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <div className="w-10 h-10 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center text-lg group-hover:scale-110 transition">
                    📤
                  </div>
                )}
                <div>
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                    Click to Browse
                  </span>
                  <span className="text-xs text-text-muted"> or drag & drop</span>
                </div>
                <p className="text-[10px] text-text-muted">Supports PNG, JPG, WebP, SVG (Auto-compressed)</p>
              </label>
            </div>
          </div>

          {/* Method 2: Preset Emblems */}
          <div className="bg-background border border-panel-border rounded-2xl p-5 space-y-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">🏛️</span>
                <h3 className="font-extrabold text-sm text-text-main">Method 2: 1-Click Emblem Presets</h3>
              </div>
              <p className="text-xs text-text-muted leading-relaxed mb-3">
                Don&apos;t have a graphics designer? Pick one of our curated high-resolution study emblems:
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {presetEmblems.map((emblem) => (
                <button
                  key={emblem.id}
                  type="button"
                  onClick={() => handleSelectPreset(emblem)}
                  className="p-2.5 rounded-xl border border-panel-border hover:border-rose-500/50 hover:bg-rose-500/5 transition flex flex-col items-center gap-1.5 cursor-pointer text-center group"
                >
                  <span className="text-2xl group-hover:scale-110 transition">{emblem.icon}</span>
                  <span className="text-[9px] font-bold text-text-muted group-hover:text-text-main leading-tight line-clamp-1">
                    {emblem.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Method 3: Custom Monogram Generator */}
          <div className="bg-background border border-panel-border rounded-2xl p-5 space-y-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">✨</span>
                <h3 className="font-extrabold text-sm text-text-main">Method 3: Monogram Generator</h3>
              </div>
              <p className="text-xs text-text-muted leading-relaxed mb-3">
                Create an initial badge with luxury gradients tailored to your library name:
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <label className="text-[10px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                    Initials (1-2 chars)
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={customInitials}
                    onChange={(e) => setCustomInitials(e.target.value.toUpperCase())}
                    placeholder="e.g. TL"
                    className="w-full bg-card-bg border border-panel-border rounded-xl px-3 py-2 text-sm font-black tracking-widest text-center text-text-main uppercase focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono"
                  />
                </div>
                <div className="flex-[2]">
                  <label className="text-[10px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                    Color Theme
                  </label>
                  <select
                    value={selectedPalette}
                    onChange={(e) => setSelectedPalette(e.target.value)}
                    className="w-full bg-card-bg border border-panel-border rounded-xl px-3 py-2 text-xs font-bold text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
                  >
                    {monogramPalettes.map((pal) => (
                      <option key={pal.id} value={pal.id}>
                        {pal.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleApplyMonogram}
                className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold shadow-xs hover:opacity-90 transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>🎨</span> Apply Monogram as Logo
              </button>
            </div>
          </div>

          {/* Method 4: Direct Image URL */}
          <div className="bg-background border border-panel-border rounded-2xl p-5 space-y-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">🔗</span>
                <h3 className="font-extrabold text-sm text-text-main">Method 4: Hosted Image URL</h3>
              </div>
              <p className="text-xs text-text-muted leading-relaxed mb-3">
                Already have an image hosted online? Paste the direct URL here:
              </p>
            </div>

            <div className="space-y-3">
              <input
                type="url"
                value={logoUrl.startsWith("data:") ? "" : logoUrl}
                onChange={(e) => setLogoUrl(e.target.value.trim())}
                placeholder="https://example.com/logo.png"
                className="w-full bg-card-bg border border-panel-border rounded-xl px-3 py-2 text-xs font-mono text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              {logoUrl.startsWith("data:") && (
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  ✓ Currently using an uploaded or generated vector/data URI logo.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Live Multi-Context Preview Showcase */}
      <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-4">
        <div>
          <h3 className="font-extrabold text-sm flex items-center gap-2">
            <span>👁️</span> Live Multi-Screen Preview
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            See how your logo renders across your desk app, student ID wallet cards, and official receipts.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {/* 1. Header Bar Preview */}
          <div className="p-4 rounded-2xl bg-background border border-panel-border space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
              1. Navigation Bar
            </span>
            <div className="p-2.5 rounded-xl border border-panel-border bg-card-bg flex items-center gap-2">
              <LibraryLogo
                slug={slug}
                logoUrl={logoUrl || libraryLogoUrl}
                name={name || libraryName}
                size="sm"
              />
              <span className="font-extrabold text-xs tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-rose-600 to-amber-500 dark:from-rose-500 dark:to-amber-400 line-clamp-1">
                {name || libraryName}
              </span>
            </div>
          </div>

          {/* 2. Student ID Card Preview */}
          <div className="p-4 rounded-2xl bg-background border border-panel-border space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
              2. Student Pass (Virtual Card)
            </span>
            <div className="p-3 rounded-xl bg-gradient-to-tr from-neutral-900 to-neutral-950 border border-neutral-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LibraryLogo
                  slug={slug}
                  logoUrl={logoUrl || libraryLogoUrl}
                  name={name || libraryName}
                  size="sm"
                />
                <div>
                  <p className="text-[7px] text-rose-500 font-black uppercase tracking-widest leading-none">
                    {name || libraryName}
                  </p>
                  <p className="text-[9px] font-extrabold text-neutral-200 mt-0.5">STUDENT PASS</p>
                </div>
              </div>
              <span className="text-[8px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold">
                Seat 42
              </span>
            </div>
          </div>

          {/* 3. Tax Invoice Header Preview */}
          <div className="p-4 rounded-2xl bg-background border border-panel-border space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
              3. Digital Tax Invoice
            </span>
            <div className="p-3 rounded-xl border border-panel-border bg-card-bg flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold text-foreground line-clamp-1">
                  {name || libraryName}
                </p>
                <p className="text-[8px] text-text-muted">{city || "Dehradun"}</p>
              </div>
              <LibraryLogo
                slug={slug}
                logoUrl={logoUrl || libraryLogoUrl}
                name={name || libraryName}
                size="sm"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
