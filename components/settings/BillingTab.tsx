"use client";

import React from "react";
import { Library } from "@/lib/types";
import {
  monthlyFeeForSeats,
  planLabelForFee,
  STANDARD_MONTHLY_FEE,
  STARTER_SEAT_LIMIT,
} from "@/lib/pricing";
import { PLATFORM_SUPPORT_PHONE } from "@/lib/platformConfig";

interface BillingTabProps {
  library: Library;
  access: {
    status: string;
    isTrial: boolean;
    trialDaysRemaining: number;
    subscriptionDaysRemaining: number | null;
  };
  totalSeats: number;
  onOpenPaymentModal: () => void;
}

export default function BillingTab({
  library,
  access,
  totalSeats,
  onOpenPaymentModal,
}: BillingTabProps) {
  const effectiveFee =
    totalSeats > STARTER_SEAT_LIMIT
      ? Math.max(library.monthly_fee || 0, STANDARD_MONTHLY_FEE)
      : library.monthly_fee || monthlyFeeForSeats(totalSeats);
  const canUpgradeToStandard = totalSeats <= STARTER_SEAT_LIMIT && effectiveFee < STANDARD_MONTHLY_FEE;

  return (
    <div className="space-y-6 animate-in fade-in">
      <div className="bg-card-bg border-2 border-rose-500/30 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-panel-border pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center text-3xl shrink-0">
              💳
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-black text-text-main tracking-tight">
                  Subscription &amp; Platform License
                </h2>
                {access.isTrial ? (
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    21-Day Free Trial ({access.trialDaysRemaining} days left)
                  </span>
                ) : access.status === "active" ? (
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    Active Plan ({access.subscriptionDaysRemaining} days remaining)
                  </span>
                ) : (
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                    Expired / Renewal Required
                  </span>
                )}
              </div>
              <p className="text-xs text-text-muted mt-1">
                Manage your KaroPadhai software license, renewal dates, and instant payment receipts.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPaymentModal}
            className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 transition active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <span>⚡</span> Pay &amp; Activate Early 🚀
          </button>
        </div>

        {/* Status & Plan Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-neutral-500/5 border border-panel-border space-y-1">
            <span className="text-[10px] uppercase font-bold text-text-muted tracking-wider">Current Plan</span>
            <div className="text-lg font-black text-foreground">
              {planLabelForFee(effectiveFee)} Plan
            </div>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs text-text-muted font-medium">₹{effectiveFee} / month</p>
              {canUpgradeToStandard && (
                <button
                  type="button"
                  onClick={onOpenPaymentModal}
                  className="text-[11px] font-extrabold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  Upgrade to ₹{STANDARD_MONTHLY_FEE} →
                </button>
              )}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-neutral-500/5 border border-panel-border space-y-1">
            <span className="text-[10px] uppercase font-bold text-text-muted tracking-wider">License Expiry</span>
            <div className="text-lg font-black text-foreground">
              {access.isTrial
                ? `${access.trialDaysRemaining} Days Left`
                : library.subscription_ends_at
                  ? new Date(library.subscription_ends_at).toLocaleDateString("en-IN", { dateStyle: "medium" })
                  : "Lifetime Active"}
            </div>
            <p className="text-xs text-text-muted font-medium">
              {access.isTrial ? "Trial Evaluation Phase" : "Automatic data preservation guaranteed"}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-neutral-500/5 border border-panel-border space-y-1">
            <span className="text-[10px] uppercase font-bold text-text-muted tracking-wider">Total Seats Managed</span>
            <div className="text-lg font-black text-foreground">
              {totalSeats} Physical Seats
            </div>
            <p className="text-xs text-text-muted font-medium">Multi-shift &amp; sheet configs included</p>
          </div>
        </div>

        {/* Instant In-Person Field Sales Payment Info Box */}
        <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-card-bg to-emerald-500/5 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <h4 className="font-extrabold text-foreground flex items-center gap-1.5 text-sm">
              <span>📱</span> Instant On-The-Spot Payment (UPI QR)
            </h4>
            <p className="text-text-muted leading-relaxed max-w-xl">
              Want to pay right now on the spot? Click the button to scan our official dynamic UPI QR code with GPay, PhonePe, or Paytm and confirm your UTR reference. Our team will verify and add 30 days instantly.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPaymentModal}
            className="px-5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white font-bold text-xs shadow-sm transition active:scale-95 shrink-0 flex items-center gap-1.5 cursor-pointer"
          >
            <span>💳</span> Pay via UPI &amp; Confirm
          </button>
        </div>

        {/* Multi-Branch Add-On */}
        <div className="p-5 rounded-2xl bg-sky-500/5 border border-sky-500/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <h4 className="font-extrabold text-foreground flex items-center gap-1.5 text-sm">
              <span>🏢</span> Opening a 2nd Branch? (₹299/month)
            </h4>
            <p className="text-text-muted leading-relaxed max-w-xl">
              Launch an isolated branch desk with its own seat matrix, staff passcode, UPI ledger, and subdomain — at the ₹299/month multi-branch rate after a 21-day free trial.
            </p>
          </div>
          <a
            href={`/signup?name=${encodeURIComponent(`${library.name} Branch 2`)}&parent=${encodeURIComponent(library.slug)}`}
            className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-sm transition active:scale-95 shrink-0 flex items-center gap-1.5 cursor-pointer"
          >
            <span>+</span> Add New Branch (₹299/mo)
          </a>
        </div>

        {/* Data Safety & Founder Support */}
        <div className="pt-2 border-t border-panel-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-muted">
          <div className="flex items-center gap-2">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>Zero lock-in • 100% data preservation even if subscription expires</span>
          </div>
          <div>
            Founder Desk Support:{" "}
            <a href={`tel:+91${PLATFORM_SUPPORT_PHONE}`} className="font-bold text-rose-600 hover:underline">
              +91 {PLATFORM_SUPPORT_PHONE}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
