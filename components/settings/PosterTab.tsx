"use client";

import React from "react";
import Link from "next/link";
import LibraryLogo from "@/lib/LibraryLogo";

interface PosterTabProps {
  slug: string;
  logoUrl: string;
  libraryLogoUrl?: string | null;
  name: string;
  libraryName: string;
  address: string;
  city: string;
  entranceQrImage: string;
  entranceJoinUrl: string;
}

export default function PosterTab({
  slug,
  logoUrl,
  libraryLogoUrl,
  name,
  libraryName,
  address,
  city,
  entranceQrImage,
  entranceJoinUrl,
}: PosterTabProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card-bg border border-panel-border rounded-2xl p-4 shadow-sm print:hidden">
        <div>
          <h3 className="font-extrabold text-sm text-text-main flex items-center gap-2">
            <span>🖨️</span> Printable Entrance Door Poster &amp; Studio
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 border border-rose-500/20">
              Studio Available
            </span>
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            Print this A4 sheet for your front glass door, or launch the multi-template studio for tent cards &amp; Wi-Fi stands.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/l/${slug}/print`}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-black text-xs shadow-sm transition active:scale-95 flex items-center gap-1.5"
          >
            <span>✨</span> Open Full Print Studio ↗
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-500/10 text-text-main font-bold text-xs shadow-sm transition active:scale-95 cursor-pointer flex items-center gap-1.5"
          >
            <span>🖨️</span> Print Quick A4
          </button>
        </div>
      </div>

      {/* Poster Sheet View */}
      <div className="bg-white text-neutral-900 border-2 border-neutral-300 rounded-3xl p-8 max-w-xl mx-auto text-center shadow-xl print:border-none print:shadow-none print:p-4 print:max-w-none">
        <div className="flex justify-center mb-3">
          <LibraryLogo
            slug={slug}
            logoUrl={logoUrl || libraryLogoUrl}
            name={name || libraryName}
            size="2xl"
            className="shadow-md"
          />
        </div>

        <h1 className="text-3xl font-black tracking-tight text-neutral-900">
          {name || libraryName}
        </h1>
        <p className="text-xs font-semibold text-neutral-500 uppercase tracking-widest mt-1">
          📍 {address || city || "Dehradun"} • Self-Service Admission Desk
        </p>

        <div className="my-6 p-6 rounded-2xl bg-neutral-50 border border-neutral-200 inline-block shadow-inner">
          <img
            src={entranceQrImage}
            alt="Entrance QR Code"
            className="w-64 h-64 mx-auto rounded-xl shadow-sm border border-neutral-200"
          />
          <div className="text-[11px] font-mono text-neutral-500 mt-2">
            Scan with any Phone Camera or QR Scanner
          </div>
        </div>

        {/* 4 Easy Steps */}
        <div className="text-left bg-neutral-100 rounded-2xl p-4.5 border border-neutral-200 max-w-md mx-auto space-y-2.5">
          <div className="font-extrabold text-xs text-neutral-900 uppercase tracking-wider text-center mb-1">
            ⚡ 4 Simple Steps to Get Your Seat:
          </div>
          <div className="flex items-start gap-2.5 text-xs text-neutral-700">
            <span className="font-black text-rose-600">1.</span>
            <span><strong>Scan this QR</strong> on your phone to open the admission form.</span>
          </div>
          <div className="flex items-start gap-2.5 text-xs text-neutral-700">
            <span className="font-black text-rose-600">2.</span>
            <span><strong>Choose your shift</strong> (Morning, Evening, Night, or Full Day).</span>
          </div>
          <div className="flex items-start gap-2.5 text-xs text-neutral-700">
            <span className="font-black text-rose-600">3.</span>
            <span><strong>Pay fee via UPI</strong> (GPay, PhonePe, Paytm, or BHIM).</span>
          </div>
          <div className="flex items-start gap-2.5 text-xs text-neutral-700">
            <span className="font-black text-rose-600">4.</span>
            <span><strong>Show desk staff</strong> your UTR confirmation to receive your seat number!</span>
          </div>
        </div>

        <div className="text-[10px] text-neutral-400 mt-6 font-mono">
          Direct URL: {entranceJoinUrl}
        </div>
      </div>
    </div>
  );
}
