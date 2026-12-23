import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "All Features — Seat Matrix, Fee Collection, Staff & WhatsApp",
  description:
    "Explore KaroPadhai features: seat matrix, fee collection, late-fee tracker, joined/left reports, receipts, expenses P&L, staff roles & WhatsApp reminders.",
  keywords: [
    "KaroPadhai features",
    "Karo Padhai features",
    "library fee collection app",
    "library members list app",
    "library staff management app",
    "library expense and profit tracker",
    "WhatsApp fee reminder library",
    "Indian library app features",
  ],
  alternates: { canonical: "/features" },
  openGraph: {
    title: "All Features | KaroPadhai (Karo Padhai)",
    description:
      "Every module inside India's study library management app—seats, shifts, money, members, receipts, staff access, WhatsApp reminders, and branded websites.",
    url: `${SITE_URL}/features`,
    siteName: "KaroPadhai (Karo Padhai)",
    locale: "en_IN",
    type: "website",
  },
};

const FEATURE_GROUPS = [
  {
    title: "Dashboard & Live Seat Control",
    items: [
      ["Interactive Seat Matrix", "Live color-coded map for 20 to 500+ seats (Free, Full Day, Partial, Double-Shift, Overdue) with 5 size presets and fullscreen reception kiosk mode."],
      ["Double-Shift Clash Prevention", "Assign two distinct students to one desk across Morning and Evening shifts with automatic conflict detection."],
      ["Floor Zones & Floating Passes", "Organize Ground Floor, AC Hall, Silent Zone, or cabins, plus issue unseated floating memberships."],
      ["Sticky Notes & Broadcasts", "Keep front-desk handover notes and send 1-click WhatsApp fee/schedule change notices."],
    ],
  },
  {
    title: "Members & Monthly Retention Reports",
    items: [
      ["Complete Members Ledger", "Search any student by ID, name, or 10-digit phone with full seat history, Aadhaar field, and receipt archive."],
      ["Joined This Month Tab", "Track every new admission in the current calendar month with 1-click Excel/CSV download."],
      ["Left This Month Tab", "Immediately see vacated and churned students each month for follow-ups and retention insights."],
      ["Family Phone Sharing & Register IDs", "Multiple siblings share one phone with separate Student IDs while preserving your physical register numbers."],
    ],
  },
  {
    title: "Money Management, Fees & Receipts",
    items: [
      ["Daily Fee Collection Ledger", "Date-filtered Cash vs. Soundbox UPI breakdowns, totals, edit/vacate actions, and CA-ready UTF-8 CSV exports."],
      ["Overdue & Late-Fee Urgency Tracker", "Automatically flags expired seats into 3 urgency tiers (1–3d grace, 4–7d urgent, 7+d critical) with pending rupee totals."],
      ["Printable Receipts & 0% UPI QR", "Generate clean tax/fee receipts, digital passes with self-renewal QR, and pre-filled NPCI Soundbox UPI QR codes."],
      ["Expenses & Real Net Profit (P&L)", "Log rent, electricity, Wi-Fi, water, salary, repairs & misc expenses to see exact net in-hand profit and margin %."],
    ],
  },
  {
    title: "Staff Security, Automation & Growth",
    items: [
      ["Owner vs. Staff Access Control", "Separate staff & owner passcodes (plus Google sign-in for owners) keep profits, pricing, and resets owner-only."],
      ["Immutable Audit Logs", "Every receipt edit, seat vacate, deletion, and ID change is logged for accountability."],
      ["WhatsApp Reminders & Batch Queue", "Send unlimited ₹0 renewal reminders straight from your own WhatsApp number using the Remind Queue launcher."],
      ["Door QR, Branded Subdomains & Print Studio", "Entrance self-admission QR with soundbox UTR & audio chime, free *.karopadhai.com website, A4 door posters, tent cards, Wi-Fi QR stickers, and Excel/JSON backups."],
      ["AI Study Hub for Competitive Exams", "Included free for every library student: UPSC, SSC, NEET, JEE & CA PYQ-style practice quizzes, AI doubt solver, focus timer, weak-topic tracker, and 7-day library leaderboard."],
    ],
  },
];

export default function FeaturesPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "All Features", item: `${SITE_URL}/features` },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className="sticky top-0 z-40 bg-background/85 backdrop-blur-xl border-b border-panel-border px-4 md:px-8">
        <div className="max-w-6xl mx-auto h-16 flex items-center justify-between gap-4">
          <Link href="/" className="font-black text-sm tracking-[0.12em] text-foreground">
            KARO<span className="text-rose-600 dark:text-rose-400">PADHAI</span>
          </Link>
          <nav className="hidden sm:flex items-center gap-6 text-xs font-semibold text-text-muted">
            <Link href="/" className="hover:text-foreground transition">Home</Link>
            <Link href="/library-management-app" className="hover:text-foreground transition">Why KaroPadhai</Link>
            <Link href="/l/demo-library" className="hover:text-foreground transition">Live Demo</Link>
            <Link href="/contact" className="hover:text-foreground transition">Support</Link>
          </nav>
          <Link
            href="/signup"
            className="px-4 py-2 rounded-full bg-foreground text-background text-xs font-bold hover:opacity-90 transition whitespace-nowrap"
          >
            Start Free Trial
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 md:px-8 py-14 sm:py-20 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
            Complete Feature Catalog
          </p>
          <h1
            className="text-balance font-black tracking-[-0.035em] leading-[1.05] text-foreground"
            style={{ fontSize: "clamp(2.2rem, 4.6vw, 3.6rem)" }}
          >
            Every tool an Indian study library needs.
          </h1>
          <p className="text-pretty text-base text-text-muted leading-relaxed">
            Built by watching how real reading halls manage desks, cash, Soundbox UPI, staff, and monthly renewals.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {FEATURE_GROUPS.map((group) => (
            <section
              key={group.title}
              className="bg-card-bg border border-panel-border rounded-[28px] p-7 space-y-5"
            >
              <h2 className="text-xl font-black tracking-tight text-foreground pb-4 border-b border-panel-border">
                {group.title}
              </h2>
              <ul className="space-y-4">
                {group.items.map(([name, desc]) => (
                  <li key={name} className="space-y-1">
                    <h3 className="text-sm font-black text-foreground">{name}</h3>
                    <p className="text-xs sm:text-sm text-text-muted leading-relaxed">{desc}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <section className="rounded-[32px] bg-slate-950 text-white p-8 sm:p-12 text-center space-y-5">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
            Test every feature inside our 200-seat Live Demo
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/signup" className="px-7 py-3.5 rounded-full bg-white text-slate-950 font-bold text-sm hover:bg-slate-100 transition">
              Start 21-Day Free Trial →
            </Link>
            <Link href="/l/demo-library" className="px-7 py-3.5 rounded-full border border-white/25 text-white font-bold text-sm hover:bg-white/10 transition">
              Explore Live Demo ↗
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
