"use client";

import { useState, useRef, type KeyboardEvent } from "react";
import Link from "next/link";

type ShowcaseTab = "whatsapp" | "qr_poster" | "owner_pnl";

const SHOWCASE_TABS: Array<{ id: ShowcaseTab; label: string; shortLabel: string }> = [
  { id: "whatsapp", label: "Digital Pass & WhatsApp", shortLabel: "Digital Pass" },
  { id: "qr_poster", label: "Door QR Self-Admission", shortLabel: "QR Admission" },
  { id: "owner_pnl", label: "Owner P&L & Audit Logs", shortLabel: "Owner P&L" },
];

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
    a: "No credit card is required to start. After 21 days, it is ₹299/month for 100 seats or below, ₹599/month standard for unlimited seats, and ₹299/month per extra branch. Your data stays safe even if you pause.",
  },
  {
    q: "Does it work on both reception laptops and mobile phones?",
    a: "Yes. KaroPadhai works in any browser on Windows, Mac, Android, and iPhone—and can be installed as a lightweight (<2MB) app right on your phone's home screen.",
  },
  {
    q: "What if I own 2 or more library branches?",
    a: "Each extra branch gets its own isolated desk, staff logins, UPI ledger, and public website for just +₹299/month, while you can oversee all branches cleanly.",
  },
];

function TabIcon({ id }: { id: ShowcaseTab }) {
  if (id === "whatsapp") {
    return (
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      </svg>
    );
  }
  if (id === "qr_poster") {
    return (
      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2" />
      </svg>
    );
  }
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path d="M3 3v18h18" />
      <path d="m19 9-5 5-4-4-3 3" />
    </svg>
  );
}

export function ProductShowcaseSection() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("whatsapp");
  const tabRefs = useRef<Partial<Record<ShowcaseTab, HTMLButtonElement | null>>>({});

  const selectTab = (id: ShowcaseTab, focus = false) => {
    setActiveTab(id);
    const el = tabRefs.current[id];
    if (el) {
      if (focus) el.focus();
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = SHOWCASE_TABS.findIndex((t) => t.id === activeTab);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      selectTab(SHOWCASE_TABS[(idx + 1) % SHOWCASE_TABS.length].id, true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      selectTab(SHOWCASE_TABS[(idx - 1 + SHOWCASE_TABS.length) % SHOWCASE_TABS.length].id, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      selectTab(SHOWCASE_TABS[0].id, true);
    } else if (e.key === "End") {
      e.preventDefault();
      selectTab(SHOWCASE_TABS[SHOWCASE_TABS.length - 1].id, true);
    }
  };

  return (
    <section id="showcase" aria-labelledby="showcase-heading" className="py-20 sm:py-24 px-4 md:px-8 max-w-6xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div className="space-y-3 max-w-xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
            Product Tour
          </p>
          <h2
            id="showcase-heading"
            className="text-balance font-black tracking-[-0.03em] leading-[1.08] text-foreground"
            style={{ fontSize: "clamp(1.85rem, 3.6vw, 2.75rem)" }}
          >
            Built for speed at the reception desk.
          </h2>
          <p className="text-pretty text-sm sm:text-[15px] text-text-muted leading-relaxed">
            Switch between the three workflows Indian study library owners run every single day.
          </p>
        </div>

        {/* Single-row accessible scrolling tablist */}
        <div className="border-b border-panel-border max-w-full">
          <div
            role="tablist"
            aria-label="KaroPadhai core workflows"
            onKeyDown={handleTabKeyDown}
            className="mwg-tablist gap-1"
          >
            {SHOWCASE_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(tab.id)}
                  className={`mwg-tab px-4 py-3 text-xs sm:text-[13px] font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                    selected
                      ? "text-foreground"
                      : "text-text-muted hover:text-foreground"
                  }`}
                >
                  <TabIcon id={tab.id} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Stacked panels: no padding/border on the tabpanel itself */}
      <div className="grid grid-cols-1">
        {/* Panel 1: Digital Pass & WhatsApp */}
        <div
          role="tabpanel"
          aria-labelledby="tab-whatsapp"
          hidden={activeTab !== "whatsapp"}
          tabIndex={activeTab === "whatsapp" ? 0 : undefined}
          className="col-start-1 row-start-1 rounded-[28px]"
        >
          <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-10 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold tracking-wide uppercase">
                Instant Student Confidence
              </span>
              <h3 className="text-balance text-2xl sm:text-3xl font-black tracking-[-0.025em] leading-[1.15] text-foreground">
                Branded receipts &amp; digital IDs on WhatsApp in one click
              </h3>
              <p className="text-pretty text-sm text-text-muted leading-relaxed">
                No thermal printer needed. The moment you collect a fee, send a clean digital receipt link and student pass straight to WhatsApp—with seat number, shift timing, and renewal date.
              </p>
              <ul className="space-y-2.5 text-sm text-foreground/90 font-medium">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-black">✓</span>
                  <span>One-tap WhatsApp renewal reminders for overdue seats</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-black">✓</span>
                  <span>Printable A4 / thermal receipts &amp; student ID cards</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-black">✓</span>
                  <span>Self-service student portal at <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400">/student</code></span>
                </li>
              </ul>
              <div className="pt-1">
                <Link
                  href="/l/demo-library"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-foreground text-background hover:opacity-90 text-xs font-extrabold transition"
                >
                  <span>Try It in Live Demo</span>
                  <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="bg-background border border-panel-border rounded-3xl p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-panel-border pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-600 to-amber-500 text-white font-black text-xs flex items-center justify-center shadow-sm">
                      SL
                    </div>
                    <div>
                      <div className="text-sm font-black text-foreground">Student&apos;s Study Lounge</div>
                      <div className="text-[11px] text-text-muted">Verified Digital Pass • Receipt #142</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-black tracking-wider">
                    ACTIVE
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-card-bg border border-panel-border">
                    <div className="text-[10px] text-text-muted uppercase tracking-wider font-bold">Student</div>
                    <div className="text-sm font-black text-foreground mt-1">Aarav Sharma</div>
                    <div className="text-[11px] text-text-muted font-mono tabular-nums mt-0.5">ID #1042</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-card-bg border border-panel-border">
                    <div className="text-[10px] text-text-muted uppercase tracking-wider font-bold">Allocated Seat</div>
                    <div className="text-sm font-black text-rose-600 dark:text-rose-400 mt-1">Seat #24</div>
                    <div className="text-[11px] text-text-muted mt-0.5">Full Day • 6 AM–12 AM</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-card-bg border border-panel-border">
                    <div className="text-[10px] text-text-muted uppercase tracking-wider font-bold">Fee Paid</div>
                    <div className="text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-1">₹900 (UPI)</div>
                    <div className="text-[11px] text-text-muted mt-0.5">0% Gateway Fee</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-card-bg border border-panel-border">
                    <div className="text-[10px] text-text-muted uppercase tracking-wider font-bold">Valid Till</div>
                    <div className="text-sm font-black text-foreground mt-1">17 Jan 2027</div>
                    <div className="text-[11px] text-text-muted mt-0.5">30 days remaining</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Panel 2: Door QR Self-Admission */}
        <div
          role="tabpanel"
          aria-labelledby="tab-qr_poster"
          hidden={activeTab !== "qr_poster"}
          tabIndex={activeTab === "qr_poster" ? 0 : undefined}
          className="col-start-1 row-start-1 rounded-[28px]"
        >
          <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-10 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[11px] font-extrabold tracking-wide uppercase">
                Zero Paper Forms
              </span>
              <h3 className="text-balance text-2xl sm:text-3xl font-black tracking-[-0.025em] leading-[1.15] text-foreground">
                Students scan at your door, you approve in one click
              </h3>
              <p className="text-pretty text-sm text-text-muted leading-relaxed">
                Generate a branded A4 poster from Owner Settings and place it on your entrance glass. Walk-in students fill their own name, phone, and shift—and pay straight to your UPI QR.
              </p>
              <ul className="space-y-2.5 text-sm text-foreground/90 font-medium">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-black">✓</span>
                  <span>Eliminates manual typing errors at the front desk</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-black">✓</span>
                  <span>10-digit mobile &amp; family phone sharing built in</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-black">✓</span>
                  <span>Staff picks any free seat and clicks Approve</span>
                </li>
              </ul>
              <div className="pt-1">
                <Link
                  href="/l/demo-library/join"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-foreground text-background hover:opacity-90 text-xs font-extrabold transition"
                >
                  <span>Preview QR Admission Form</span>
                  <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="bg-background border border-panel-border rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
                <div className="w-36 h-36 rounded-2xl bg-white p-3.5 border border-black/10 shrink-0 flex items-center justify-center shadow-sm">
                  <svg viewBox="0 0 100 100" className="w-full h-full text-slate-900" aria-hidden="true">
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
                <div className="space-y-2.5 text-center sm:text-left">
                  <div className="text-[10px] font-black uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
                    Entrance Poster Preview
                  </div>
                  <div className="text-lg font-black tracking-tight text-foreground">
                    Scan to Join Our Library
                  </div>
                  <ol className="text-xs text-text-muted leading-relaxed space-y-1">
                    <li>1. Scan QR with phone camera</li>
                    <li>2. Choose Morning, Evening, or Full Day</li>
                    <li>3. Pay via UPI &amp; receive your Seat ID</li>
                  </ol>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Panel 3: Owner P&L & Audit Logs */}
        <div
          role="tabpanel"
          aria-labelledby="tab-owner_pnl"
          hidden={activeTab !== "owner_pnl"}
          tabIndex={activeTab === "owner_pnl" ? 0 : undefined}
          className="col-start-1 row-start-1 rounded-[28px]"
        >
          <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-10 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[11px] font-extrabold tracking-wide uppercase">
                Owner-Only Control
              </span>
              <h3 className="text-balance text-2xl sm:text-3xl font-black tracking-[-0.025em] leading-[1.15] text-foreground">
                Know your exact net profit, cash vs. UPI &amp; staff activity
              </h3>
              <p className="text-pretty text-sm text-text-muted leading-relaxed">
                Staff handle daily admissions without ever seeing your monthly profit or settings. Owners get P&amp;L breakdowns, expense tracking, immutable audit logs, and 1-click Excel backups.
              </p>
              <ul className="space-y-2.5 text-sm text-foreground/90 font-medium">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-black">✓</span>
                  <span>Separate Owner Passcode / Google Sign-In vs. Staff Passcode</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-black">✓</span>
                  <span>Tracks every receipt edit, vacate, and ID change in Audit Logs</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-black">✓</span>
                  <span>Strict per-library isolation—your data never mixes</span>
                </li>
              </ul>
              <div className="pt-1">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-foreground text-background hover:opacity-90 text-xs font-extrabold transition"
                >
                  <span>Start 21-Day Free Trial</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="bg-background border border-panel-border rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-4 rounded-2xl bg-card-bg border border-panel-border">
                    <div className="text-[10px] text-text-muted uppercase tracking-wider font-bold">Revenue</div>
                    <div className="text-sm sm:text-base font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">₹1,48,500</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-card-bg border border-panel-border">
                    <div className="text-[10px] text-text-muted uppercase tracking-wider font-bold">Expenses</div>
                    <div className="text-sm sm:text-base font-black font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">₹42,000</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-card-bg border border-panel-border">
                    <div className="text-[10px] text-text-muted uppercase tracking-wider font-bold">Net Profit</div>
                    <div className="text-sm sm:text-base font-black font-mono tabular-nums text-foreground mt-1">₹1,06,500</div>
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-card-bg border border-panel-border space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-text-muted">Monthly Occupancy</span>
                    <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">91% Full</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-neutral-500/15 overflow-clip">
                    <div className="h-full w-[91%] rounded-full bg-gradient-to-r from-rose-500 to-amber-500" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-text-muted pt-1">
                    <span>UPI Soundbox: <strong className="text-foreground tabular-nums">68%</strong></span>
                    <span>Cash Ledger: <strong className="text-foreground tabular-nums">32%</strong></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FaqSection() {
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mwg-accordion py-20 sm:py-24 px-4 md:px-8 max-w-4xl mx-auto"
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <div className="text-center space-y-3 mb-12">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
          Common Questions
        </p>
        <h2
          id="faq-heading"
          className="text-balance font-black tracking-[-0.03em] leading-[1.08] text-foreground"
          style={{ fontSize: "clamp(1.85rem, 3.6vw, 2.65rem)" }}
        >
          Everything owners ask before switching.
        </h2>
      </div>

      <div className="divide-y divide-panel-border border-y border-panel-border">
        {FAQS.map((item, idx) => (
          <details key={item.q} open={idx === 0} className="group">
            <summary className="py-5 px-2 text-left text-[15px] sm:text-base font-bold text-foreground hover:text-rose-600 dark:hover:text-rose-400 transition-colors">
              <svg
                className="mwg-chevron text-rose-600 dark:text-rose-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
              <span>{item.q}</span>
            </summary>
            <div className="pb-5 pl-[2rem] pr-2 text-sm text-text-muted leading-relaxed text-pretty max-w-3xl">
              {item.a}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

export function SavingsCalculatorSection() {
  const [monthlyUpiStudents, setMonthlyUpiStudents] = useState<number>(150);
  const avgFee = 800;
  const monthlyUpiVolume = monthlyUpiStudents * avgFee;
  const gatewayFeeLost = Math.round(monthlyUpiVolume * 0.02);
  const libraryOsCost = monthlyUpiStudents <= 100 ? 299 : 599;
  const netMonthlySavings = Math.max(0, gatewayFeeLost - libraryOsCost);

  return (
    <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-10 max-w-5xl mx-auto shadow-sm space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-panel-border">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400">
            0% Soundbox UPI Calculator
          </p>
          <h3 className="text-xl sm:text-2xl font-black tracking-[-0.02em] text-foreground">
            Compare against 2% payment gateways
          </h3>
        </div>
        <div className="px-5 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-left sm:text-right shrink-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Net Monthly Savings
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400 leading-tight mt-0.5">
            +₹{netMonthlySavings.toLocaleString("en-IN")}
            <span className="text-xs font-bold opacity-80">/mo</span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
          <label htmlFor="upi-students-range" className="font-semibold text-text-muted">
            Students paying via UPI each month
          </label>
          <span className="font-mono font-black tabular-nums text-foreground">
            {monthlyUpiStudents} students{" "}
            <span className="text-text-muted font-semibold">
              (₹{monthlyUpiVolume.toLocaleString("en-IN")}/mo)
            </span>
          </span>
        </div>
        <input
          id="upi-students-range"
          type="range"
          min={25}
          max={450}
          step={25}
          value={monthlyUpiStudents}
          onChange={(e) => setMonthlyUpiStudents(Number(e.target.value))}
          className="w-full h-2 accent-rose-600 cursor-pointer rounded-full"
        />
        <div className="flex justify-between text-[11px] text-text-muted font-mono tabular-nums">
          <span>25</span>
          <span>150</span>
          <span>300</span>
          <span>450 students</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-background border border-panel-border">
          <div className="text-[11px] text-text-muted uppercase tracking-wider font-bold">2% Gateway Fee</div>
          <div className="text-lg font-black font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1.5">
            −₹{gatewayFeeLost.toLocaleString("en-IN")}/mo
          </div>
        </div>
        <div className="p-5 rounded-2xl bg-background border border-panel-border">
          <div className="text-[11px] text-text-muted uppercase tracking-wider font-bold">KaroPadhai Plan</div>
          <div className="text-lg font-black font-mono tabular-nums text-foreground mt-1.5">
            ₹{libraryOsCost}/mo flat
          </div>
        </div>
        <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 uppercase tracking-wider font-bold">Soundbox UPI</div>
          <div className="text-lg font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
            ₹0 (100% yours)
          </div>
        </div>
      </div>
    </div>
  );
}
