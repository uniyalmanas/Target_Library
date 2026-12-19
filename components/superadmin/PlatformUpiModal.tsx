"use client";

import React from "react";
import { generateUpiQrCodeUrl } from "@/lib/upi";
import { PLATFORM_UPI_ID, PLATFORM_UPI_NAME } from "@/lib/platformConfig";

interface PlatformUpiModalProps {
  isOpen: boolean;
  onClose: () => void;
  platformUpiId: string;
  setPlatformUpiId: (val: string) => void;
  platformUpiName: string;
  setPlatformUpiName: (val: string) => void;
  platformPhone: string;
  setPlatformPhone: (val: string) => void;
  savingUpi: boolean;
  upiSaveFeedback: { type: "success" | "error"; message: string } | null;
  onSubmit: (e: React.FormEvent) => void;
}

export default function PlatformUpiModal({
  isOpen,
  onClose,
  platformUpiId,
  setPlatformUpiId,
  platformUpiName,
  setPlatformUpiName,
  platformPhone,
  setPlatformPhone,
  savingUpi,
  upiSaveFeedback,
  onSubmit,
}: PlatformUpiModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 md:p-6 z-50 overflow-y-auto animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="my-auto bg-card-bg border-2 border-amber-500/30 rounded-3xl max-w-xl w-full shadow-2xl animate-in fade-in zoom-in duration-150 flex flex-col max-h-[calc(100vh-2rem)] sm:max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-panel-border p-4 sm:p-5 shrink-0 bg-card-bg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-xl shrink-0">
              💳
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-text-main flex items-center gap-2">
                SaaS Receiver UPI Settings
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-600 dark:text-amber-400">
                  Founder Only
                </span>
              </h3>
              <p className="text-xs text-text-muted">
                Configure where library owners send subscription &amp; renewal payments.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-neutral-500/10 hover:bg-neutral-500/20 text-text-muted hover:text-text-main flex items-center justify-center text-sm font-bold cursor-pointer transition shrink-0"
            title="Close (Esc)"
          >
            ✕
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto flex-1 overscroll-contain">
          {upiSaveFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                upiSaveFeedback.type === "success"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
              }`}
            >
              <span className="text-sm">{upiSaveFeedback.type === "success" ? "✓" : "⚠️"}</span>
              <span>{upiSaveFeedback.message}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <label className="font-bold block mb-1 text-text-main">
                  Founder Receiver UPI ID *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. yourname@okhdfcbank"
                  value={platformUpiId}
                  onChange={(e) => setPlatformUpiId(e.target.value)}
                  className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-xs font-mono font-bold text-text-main focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[10px] text-text-muted mt-1">
                  Direct VPA linked to your bank (GPay, PhonePe, SBI, Paytm).
                </p>
              </div>

              <div>
                <label className="font-bold block mb-1 text-text-main">
                  Payee Display Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Your Business Name"
                  value={platformUpiName}
                  onChange={(e) => setPlatformUpiName(e.target.value)}
                  className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-xs text-text-main focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[10px] text-text-muted mt-1">
                  Shown to library owners in payment prompts and bank confirmation.
                </p>
              </div>

              <div>
                <label className="font-bold block mb-1 text-text-main">
                  Founder Support Phone *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 9999999999"
                  value={platformPhone}
                  onChange={(e) => setPlatformPhone(e.target.value)}
                  className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-xs font-mono text-text-main focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[10px] text-text-muted mt-1">
                  Used for WhatsApp fast-track payment submission and urgent support.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-neutral-500/5 rounded-2xl border border-panel-border flex flex-col items-center justify-center text-center">
              <div className="text-[10px] font-bold text-text-muted uppercase tracking-wider mb-2">
                Live Scanner Preview (₹599)
              </div>
              <div className="p-2.5 bg-white rounded-xl shadow-xs border border-neutral-200 inline-block">
                <img
                  src={generateUpiQrCodeUrl(
                    {
                      upiId: platformUpiId || PLATFORM_UPI_ID,
                      payeeName: platformUpiName || PLATFORM_UPI_NAME,
                      amount: 599,
                      note: "Test Scan - KaroPadhai",
                    },
                    180
                  )}
                  alt="Live Preview QR Code"
                  className="w-36 h-36 object-contain"
                />
              </div>
              <div className="text-[11px] font-mono font-bold text-text-main mt-2">
                {platformUpiId || PLATFORM_UPI_ID}
              </div>
              <p className="text-[10px] text-text-muted mt-1 leading-tight max-w-[200px]">
                Scan this test QR with your phone to verify it opens your bank account.
              </p>
            </div>
          </div>

          <div className="p-3 bg-amber-500/10 border border-amber-500/25 rounded-xl text-amber-800 dark:text-amber-200 text-[11px] leading-relaxed">
            ℹ️ <strong>Instant Live Sync:</strong> When you hit save, all payment screens (Pay &amp; Activate Early popup, trial banners, and subscription lock walls) across all study libraries in Dehradun update in real-time.
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-panel-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-panel-border text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingUpi}
              className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-md shadow-amber-600/20 transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <span>{savingUpi ? "⏳" : "💾"}</span>
              {savingUpi ? "Saving Configuration..." : "Save Receiver Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
