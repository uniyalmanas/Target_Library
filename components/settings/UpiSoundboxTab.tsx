"use client";

import React from "react";

interface UpiSoundboxTabProps {
  upiId: string;
  setUpiId: (val: string) => void;
  upiName: string;
  setUpiName: (val: string) => void;
}

export default function UpiSoundboxTab({
  upiId,
  setUpiId,
  upiName,
  setUpiName,
}: UpiSoundboxTabProps) {
  return (
    <div className="space-y-6">
      <div className="bg-card-bg border border-panel-border rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <span>🔊</span> Desk Soundbox &amp; UPI Integration (Method B)
          </h2>
          <p className="text-xs text-text-muted mt-0.5">
            Direct bank deposits with 0% payment gateway fees. All entrance student payments credit directly to your account.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
              Desk UPI ID / VPA *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. yourlibrary@upi or 9876543210@paytm"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-sm font-mono text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <p className="text-[10px] text-text-muted mt-1">
              The UPI ID linked to your desk Paytm, PhonePe, or Google Pay Soundbox.
            </p>
          </div>

          <div>
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
              Merchant / Owner Display Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. The Target Library"
              value={upiName}
              onChange={(e) => setUpiName(e.target.value)}
              className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <p className="text-[10px] text-text-muted mt-1">
              Displayed in the student&apos;s UPI app when they pay fees.
            </p>
          </div>
        </div>

        {/* How it works info banner */}
        <div className="p-4 rounded-2xl bg-neutral-500/5 border border-panel-border space-y-2 text-xs">
          <div className="font-bold flex items-center gap-1.5 text-text-main">
            <span>ℹ️</span> How Soundbox Verification Works:
          </div>
          <ol className="list-decimal list-inside space-y-1 text-text-muted text-[11px] leading-relaxed">
            <li>Student scans the front door QR poster and pays ₹600 via their UPI app.</li>
            <li>Your physical desk soundbox speaks aloud: <em>&quot;Paytm par chhe sau rupaye praapt hue&quot;</em>.</li>
            <li>Student submits their 12-digit UTR reference number into the app.</li>
            <li>Desk staff sees the incoming request alert on their screen, verifies the UTR, and clicks <strong>Approve</strong> to assign a seat.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
