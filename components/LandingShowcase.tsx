"use client";

import { useState } from "react";
import Link from "next/link";

type ShowcaseTab = "whatsapp" | "qr_poster" | "owner_pnl";

const FAQS = [
  {
    q: "Can we import our existing paper register or Excel sheet?",
    a: "Yes. You can keep your exact physical register Student IDs (e.g. #1358, #9419) and bulk-import your students via CSV/Excel in minutes—no need to renumber anything.",
  },
  {
    q: "Is my library's data completely private from other libraries?",
    a: "100%. Every library runs in its own isolated locker with independent Student IDs, Receipt numbers, Seat maps, Staff passcodes, and database-level constraints so no two libraries can ever see or touch each other's data.",
  },
  {
    q: "Do you charge any commission on student fee payments?",
    a: "Zero. Unlike payment gateways that take 2%, students pay directly to your own Paytm/PhonePe/GPay Soundbox UPI ID, and you verify the UTR in one click.",
  },
  {
    q: "What happens after the 21-day free trial?",
    a: "No credit card is required to start. After 21 days, you can pick Starter (₹299/mo up to 100 seats) or Growth Pro (₹599/mo unlimited seats). Your data stays safe even if you pause.",
  },
  {
    q: "Does it work on both reception laptops and mobile phones?",
    a: "Yes. LibraryOS works in any browser on Windows, Mac, Android, and iPhone—and can be installed as a lightweight (<2MB) app right on your phone's home screen.",
  },
  {
    q: "What if I own 2 or more library branches?",
    a: "Each extra branch gets its own isolated desk, staff logins, UPI ledger, and public website for just +₹199/month, while you can oversee all branches cleanly.",
  },
];

export function ProductShowcaseSection() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("whatsapp");

  return (
    <section id="showcase" className="py-16 px-4 md:px-8 max-w-6xl mx-auto">
      <div className="text-center space-y-2 max-w-2xl mx-auto mb-10">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <rect x="3" y="4" width="18" height="14" rx="2" />
            <path d="M8 21h8M12 18v3" />
          </svg>
          <span>See What You Get</span>
        </div>
        <h2 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight">
          Built for Speed at the Reception Desk
        </h2>
        <p className="text-xs md:text-sm text-text-muted">
          Switch between the three workflows library owners love most.
        </p>
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
        <button
          onClick={() => setActiveTab("whatsapp")}
          className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold transition cursor-pointer flex items-center gap-2 border ${
            activeTab === "whatsapp"
              ? "bg-rose-600 text-white border-rose-600 shadow-md shadow-rose-600/20"
              : "bg-card-bg text-text-muted border-panel-border hover:text-text-main"
          }`}
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
          </svg>
          <span>Digital Pass &amp; WhatsApp Receipt</span>
        </button>

        <button
          onClick={() => setActiveTab("qr_poster")}
          className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold transition cursor-pointer flex items-center gap-2 border ${
            activeTab === "qr_poster"
              ? "bg-rose-600 text-white border-rose-600 shadow-md shadow-rose-600/20"
              : "bg-card-bg text-text-muted border-panel-border hover:text-text-main"
          }`}
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2" />
          </svg>
          <span>Door QR Self-Admission</span>
        </button>

        <button
          onClick={() => setActiveTab("owner_pnl")}
          className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold transition cursor-pointer flex items-center gap-2 border ${
            activeTab === "owner_pnl"
              ? "bg-rose-600 text-white border-rose-600 shadow-md shadow-rose-600/20"
              : "bg-card-bg text-text-muted border-panel-border hover:text-text-main"
          }`}
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 3v18h18" />
            <path d="m19 9-5 5-4-4-3 3" />
          </svg>
          <span>Owner P&amp;L &amp; Audit Logs</span>
        </button>
      </div>

      {/* Showcase Card */}
      <div className="bg-card-bg border border-panel-border rounded-3xl p-6 md:p-10 shadow-xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        {activeTab === "whatsapp" && (
          <>
            <div className="space-y-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-extrabold border border-emerald-500/20">
                Instant Student Confidence
              </span>
              <h3 className="text-2xl font-black text-text-main">
                Send Branded Receipts &amp; Digital IDs on WhatsApp in 1 Click
              </h3>
              <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                No thermal printer needed. The moment you collect a fee, send a clean digital receipt link and student pass directly to the student&apos;s WhatsApp—complete with seat number, shift timing, and renewal date.
              </p>
              <ul className="space-y-2 text-xs text-text-main font-semibold">
                <li className="flex items-center gap-2">
                  <span className="text-emerald-500">✓</span> One-tap WhatsApp renewal reminders for overdue seats
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-500">✓</span> Printable A4 / thermal receipts &amp; Student ID cards
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-500">✓</span> Student self-service portal at <span className="font-mono text-rose-500">/student</span>
                </li>
              </ul>
              <Link
                href="/l/demo-library"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition"
              >
                Try It in Live Demo ↗
              </Link>
            </div>

            {/* Interactive Digital Pass SVG / UI Card */}
            <div className="bg-background border border-panel-border rounded-3xl p-5 shadow-inner space-y-4">
              <div className="flex items-center justify-between border-b border-panel-border pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-600 text-white font-black text-xs flex items-center justify-center">
                    SL
                  </div>
                  <div>
                    <div className="text-xs font-black text-text-main">Student&apos;s Study Lounge</div>
                    <div className="text-[10px] text-text-muted">Verified Digital Pass • Receipt #142</div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-black">
                  ACTIVE
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-card-bg border border-panel-border">
                  <div className="text-[10px] text-text-muted uppercase font-bold">Student</div>
                  <div className="font-black text-text-main mt-0.5">Aarav Sharma</div>
                  <div className="text-[11px] text-text-muted font-mono">ID #1042</div>
                </div>
                <div className="p-3 rounded-2xl bg-card-bg border border-panel-border">
                  <div className="text-[10px] text-text-muted uppercase font-bold">Allocated Seat</div>
                  <div className="font-black text-rose-600 dark:text-rose-400 mt-0.5">Seat #24</div>
                  <div className="text-[11px] text-text-muted">Full Day (6 AM - 12 AM)</div>
                </div>
                <div className="p-3 rounded-2xl bg-card-bg border border-panel-border">
                  <div className="text-[10px] text-text-muted uppercase font-bold">Fee Paid</div>
                  <div className="font-black text-emerald-600 dark:text-emerald-400 mt-0.5">₹900 (UPI)</div>
                  <div className="text-[11px] text-text-muted">0% Gateway Fee</div>
                </div>
                <div className="p-3 rounded-2xl bg-card-bg border border-panel-border">
                  <div className="text-[10px] text-text-muted uppercase font-bold">Valid Till</div>
                  <div className="font-black text-text-main mt-0.5">17 Jan 2027</div>
                  <div className="text-[11px] text-text-muted">30 Days Remaining</div>
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === "qr_poster" && (
          <>
            <div className="space-y-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[11px] font-extrabold border border-sky-500/20">
                Zero Paper Forms
              </span>
              <h3 className="text-2xl font-black text-text-main">
                Students Scan at Your Door, You Approve in 1 Click
              </h3>
              <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                Generate a branded A4 poster from your Owner Settings and stick it on your entrance glass. Walk-in students fill their own name, phone, and shift—and pay straight to your UPI QR.
              </p>
              <ul className="space-y-2 text-xs text-text-main font-semibold">
                <li className="flex items-center gap-2">
                  <span className="text-emerald-500">✓</span> Eliminates manual typing errors at the front desk
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-500">✓</span> 10-digit mobile &amp; family phone sharing built in
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-500">✓</span> Staff picks any free seat and clicks Approve
                </li>
              </ul>
              <Link
                href="/l/demo-library/join"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition"
              >
                Preview QR Admission Form ↗
              </Link>
            </div>

            <div className="bg-background border border-panel-border rounded-3xl p-6 shadow-inner flex flex-col sm:flex-row items-center gap-5">
              <div className="w-36 h-36 rounded-2xl bg-white p-3 border border-panel-border shrink-0 flex items-center justify-center shadow-sm">
                <svg viewBox="0 0 100 100" className="w-full h-full text-slate-900">
                  <rect x="6" y="6" width="28" height="28" rx="4" fill="none" stroke="currentColor" strokeWidth="6" />
                  <rect x="14" y="14" width="12" height="12" fill="currentColor" />
                  <rect x="66" y="6" width="28" height="28" rx="4" fill="none" stroke="currentColor" strokeWidth="6" />
                  <rect x="74" y="14" width="12" height="12" fill="currentColor" />
                  <rect x="6" y="66" width="28" height="28" rx="4" fill="none" stroke="currentColor" strokeWidth="6" />
                  <rect x="14" y="74" width="12" height="12" fill="currentColor" />
                  <rect x="44" y="10" width="10" height="10" fill="currentColor" />
                  <rect x="44" y="28" width="10" height="10" fill="currentColor" />
                  <rect x="10" y="44" width="12" height="10" fill="currentColor" />
                  <rect x="30" y="44" width="18" height="10" fill="currentColor" />
                  <rect x="56" y="44" width="12" height="10" fill="currentColor" />
                  <rect x="76" y="44" width="14" height="10" fill="currentColor" />
                  <rect x="44" y="62" width="14" height="12" fill="currentColor" />
                  <rect x="66" y="62" width="12" height="12" fill="currentColor" />
                  <rect x="82" y="78" width="12" height="16" fill="currentColor" />
                  <rect x="46" y="82" width="14" height="12" fill="currentColor" />
                </svg>
              </div>
              <div className="space-y-2 text-center sm:text-left">
                <div className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Entrance Poster Preview
                </div>
                <div className="text-base font-black text-text-main">
                  Scan to Join Our Library
                </div>
                <p className="text-xs text-text-muted leading-relaxed">
                  1. Scan QR with phone camera<br />
                  2. Choose Morning / Evening / Full Day<br />
                  3. Pay via UPI &amp; get your Seat ID at desk
                </p>
              </div>
            </div>
          </>
        )}

        {activeTab === "owner_pnl" && (
          <>
            <div className="space-y-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] font-extrabold border border-amber-500/20">
                Owner-Only Control
              </span>
              <h3 className="text-2xl font-black text-text-main">
                Know Your Exact Net Profit, Cash vs. UPI &amp; Staff Activity
              </h3>
              <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                Staff can handle daily admissions without ever seeing your total monthly profit or settings. Owners get full P&amp;L charts, expense tracking, immutable audit logs, and 1-click Excel backups.
              </p>
              <ul className="space-y-2 text-xs text-text-main font-semibold">
                <li className="flex items-center gap-2">
                  <span className="text-emerald-500">✓</span> Separate Owner Passcode / Google Sign-In vs. Staff Passcode
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-500">✓</span> Tracks every receipt edit, vacate, and ID change in Audit Logs
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-500">✓</span> Strict per-library isolation—your data never mixes with another library
                </li>
              </ul>
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition"
              >
                Start Your 21-Day Free Trial →
              </Link>
            </div>

            <div className="bg-background border border-panel-border rounded-3xl p-5 shadow-inner space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3 rounded-2xl bg-card-bg border border-panel-border">
                  <div className="text-[10px] text-text-muted font-bold">Revenue</div>
                  <div className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">₹1,48,500</div>
                </div>
                <div className="p-3 rounded-2xl bg-card-bg border border-panel-border">
                  <div className="text-[10px] text-text-muted font-bold">Expenses</div>
                  <div className="text-sm sm:text-base font-black text-rose-600 dark:text-rose-400 mt-0.5">₹42,000</div>
                </div>
                <div className="p-3 rounded-2xl bg-card-bg border border-panel-border">
                  <div className="text-[10px] text-text-muted font-bold">Net Profit</div>
                  <div className="text-sm sm:text-base font-black text-text-main mt-0.5">₹1,06,500</div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-card-bg border border-panel-border space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-text-muted">Monthly Occupancy</span>
                  <span className="text-emerald-600 dark:text-emerald-400">91% Full</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-neutral-500/15 overflow-hidden">
                  <div className="h-full w-[91%] rounded-full bg-gradient-to-r from-rose-500 to-amber-500" />
                </div>
                <div className="flex items-center justify-between text-[10px] text-text-muted pt-1">
                  <span>UPI Soundbox: 68%</span>
                  <span>Cash Ledger: 32%</span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section id="faq" className="py-16 px-4 md:px-8 max-w-4xl mx-auto">
      <div className="text-center space-y-2 mb-10">
        <div className="text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
          Common Questions
        </div>
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
          Everything Library Owners Ask Before Switching
        </h2>
      </div>

      <div className="space-y-3">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={item.q}
              className="bg-card-bg border border-panel-border rounded-2xl overflow-hidden transition-all"
            >
              <button
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-neutral-500/5 transition"
              >
                <span className="font-extrabold text-sm text-text-main">{item.q}</span>
                <span className="text-rose-600 dark:text-rose-400 font-black text-lg leading-none shrink-0">
                  {isOpen ? "−" : "+"}
                </span>
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-xs sm:text-sm text-text-muted leading-relaxed border-t border-panel-border/60 pt-3">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function SavingsCalculatorSection() {
  const [monthlyUpiStudents, setMonthlyUpiStudents] = useState<number>(150);
  const avgFee = 800;
  const monthlyUpiVolume = monthlyUpiStudents * avgFee;
  const gatewayFeeLost = Math.round(monthlyUpiVolume * 0.02); // 2% typical gateway fee
  const libraryOsCost = monthlyUpiStudents <= 100 ? 299 : 599;
  const netMonthlySavings = Math.max(0, gatewayFeeLost - libraryOsCost);

  return (
    <div className="bg-card-bg border border-panel-border rounded-3xl p-6 sm:p-8 max-w-4xl mx-auto shadow-md space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-panel-border pb-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            0% Soundbox UPI Calculator
          </span>
          <h3 className="text-lg sm:text-xl font-black text-text-main mt-0.5">
            See How Much You Save vs. 2% Payment Gateways
          </h3>
        </div>
        <div className="px-3.5 py-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-center shrink-0">
          <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">
            Net Monthly Savings
          </div>
          <div className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
            +₹{netMonthlySavings.toLocaleString("en-IN")}/mo
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-text-muted">Students paying online / UPI each month:</span>
          <span className="font-mono font-black text-rose-600 dark:text-rose-400 text-sm">
            {monthlyUpiStudents} students (~₹{monthlyUpiVolume.toLocaleString("en-IN")}/mo)
          </span>
        </div>
        <input
          type="range"
          min={25}
          max={450}
          step={25}
          value={monthlyUpiStudents}
          onChange={(e) => setMonthlyUpiStudents(Number(e.target.value))}
          className="w-full accent-rose-600 cursor-pointer"
          aria-label="Students paying via UPI each month"
        />
        <div className="flex justify-between text-[10px] text-text-muted font-mono">
          <span>25 students</span>
          <span>150 students</span>
          <span>300 students</span>
          <span>450 students</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-4 rounded-2xl bg-background border border-panel-border">
          <div className="text-[11px] text-text-muted font-bold">Typical 2% Gateway Fee</div>
          <div className="text-base font-black font-mono text-rose-600 dark:text-rose-400 mt-1">
            -₹{gatewayFeeLost.toLocaleString("en-IN")}/mo lost
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-background border border-panel-border">
          <div className="text-[11px] text-text-muted font-bold">LibraryOS Plan Cost</div>
          <div className="text-base font-black font-mono text-text-main mt-1">
            ₹{libraryOsCost}/mo flat
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25">
          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold">Soundbox UPI Fee</div>
          <div className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            ₹0 (100% Yours)
          </div>
        </div>
      </div>
    </div>
  );
}
