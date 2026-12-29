"use client";

import React, { useState } from "react";

export interface StudentActivationModalData {
  studentId: number;
  studentName: string;
  phone: string | null;
  claimUrl: string;
  whatsappUrl: string | null;
  hasEmail?: boolean;
  hasPin?: boolean;
}

interface StudentActivationModalProps {
  data: StudentActivationModalData | null;
  onClose: () => void;
  onRegenerate?: () => void;
  regenerating?: boolean;
}

export default function StudentActivationModal({
  data,
  onClose,
  onRegenerate,
  regenerating = false,
}: StudentActivationModalProps) {
  const [copied, setCopied] = useState(false);

  if (!data) return null;

  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=12&data=${encodeURIComponent(
    data.claimUrl
  )}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(data.claimUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-card-bg border border-panel-border rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-panel-border pb-3">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-lg">
              🔗
            </span>
            <div>
              <h2 className="text-base font-black text-foreground">
                Student Activation Link
              </h2>
              <p className="text-xs text-text-muted">
                {data.studentName} <span className="font-mono font-bold text-text-main">#{data.studentId}</span>
                {data.phone ? ` • +91 ${data.phone}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-text-muted hover:text-foreground hover:bg-neutral-500/10 transition cursor-pointer text-sm"
          >
            ✕
          </button>
        </div>

        {/* Status Badges */}
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
          <span
            className={`px-2 py-0.5 rounded-full border ${
              data.hasPin
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
            }`}
          >
            {data.hasPin ? "✓ PIN Already Set" : "PIN Not Set Yet"}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full border ${
              data.hasEmail
                ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25"
                : "bg-neutral-500/10 text-text-muted border-panel-border"
            }`}
          >
            {data.hasEmail ? "✓ Gmail Linked" : "Gmail Not Linked"}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25">
            Single-Use • 7 Days
          </span>
        </div>

        {/* QR Code + Instructions */}
        <div className="bg-background border border-panel-border rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-4">
          <div className="bg-white p-2 rounded-xl border border-neutral-200 shadow-xs shrink-0">
            <img src={qrSrc} alt="Activation QR" className="w-28 h-28 object-contain" />
          </div>
          <div className="text-xs text-text-muted space-y-1.5 text-center sm:text-left">
            <div className="font-extrabold text-foreground">
              Desk Scan or WhatsApp Delivery
            </div>
            <p className="leading-relaxed">
              The student can scan this QR at the reception desk or open the link to set their 4–6 digit PIN and link their Gmail for 1-tap login.
            </p>
          </div>
        </div>

        {/* Copyable Link Box */}
        <div className="space-y-1.5">
          <label className="text-[10px] font-extrabold uppercase tracking-wider text-text-muted block">
            Private Activation URL
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={data.claimUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="flex-1 bg-background border border-panel-border rounded-xl px-3 py-2 text-[11px] font-mono text-text-main outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 py-2 rounded-xl bg-card-bg border border-panel-border hover:border-foreground/30 text-xs font-bold text-foreground cursor-pointer shrink-0 transition"
            >
              {copied ? "✓ Copied!" : "Copy Link"}
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="pt-2 border-t border-panel-border flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {data.whatsappUrl ? (
              <a
                href={data.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm transition flex items-center gap-1.5"
              >
                <span>💬</span> Send via WhatsApp ↗
              </a>
            ) : (
              <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                No 10-digit phone saved — copy link or scan QR above.
              </span>
            )}
            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                disabled={regenerating}
                className="px-3 py-2 rounded-xl border border-panel-border hover:bg-neutral-500/10 text-xs font-bold text-text-muted hover:text-foreground cursor-pointer disabled:opacity-50"
              >
                {regenerating ? "Refreshing..." : "🔄 Regenerate"}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-panel-border text-xs font-semibold text-text-muted hover:text-foreground cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
