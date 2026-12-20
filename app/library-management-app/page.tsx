import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Best Indian Study Library Management App (0% UPI Fees)",
  description:
    "KaroPadhai (Karo Padhai) is the Indian library app built for self-study halls and reading rooms. Compare paper registers vs. generic apps vs. KaroPadhai: live seat matrix, double shifts, 0% Soundbox UPI, staff roles, receipts, and WhatsApp reminders.",
  keywords: [
    "Indian library app",
    "study library management app India",
    "reading room management software",
    "self study library app",
    "Karo Padhai",
    "KaroPadhai",
    "library fee collection app",
    "library seat booking software India",
  ],
  alternates: { canonical: "/library-management-app" },
  openGraph: {
    title: "Best Indian Study Library Management App | KaroPadhai (Karo Padhai)",
    description:
      "Built for Indian self-study rooms: seat matrix, double shifts, 0% Soundbox UPI, fee receipts, members left/joined reports, staff controls, and WhatsApp reminders.",
    url: `${SITE_URL}/library-management-app`,
    siteName: "KaroPadhai (Karo Padhai)",
    locale: "en_IN",
    type: "website",
  },
};

const COMPARISON = [
  {
    feature: "Double-Shift Seat Clash Prevention",
    paper: "Manual checking — frequent errors",
    generic: "Usually unsupported",
    karopadhai: "Built in (Morning + Evening + Full Day)",
  },
  {
    feature: "UPI Fee Collection Commission",
    paper: "No tracking / UTR lost",
    generic: "2% + GST gateway fees",
    karopadhai: "0% direct Soundbox UPI",
  },
  {
    feature: "WhatsApp Fee Reminders",
    paper: "Typed one by one",
    generic: "Paid SMS / bot fees",
    karopadhai: "Free unlimited pre-filled WhatsApp",
  },
  {
    feature: "Joined & Left This Month Reports",
    paper: "Counted by hand",
    generic: "Rarely tailored to reading halls",
    karopadhai: "1-click tabs + Excel/CSV export",
  },
  {
    feature: "Owner Profit & Expense P&L",
    paper: "Separate notebook",
    generic: "Missing or extra add-on",
    karopadhai: "Built in with staff access lock",
  },
  {
    feature: "Branded Library Website & Subdomain",
    paper: "None",
    generic: "Not included",
    karopadhai: "Free *.karopadhai.com site",
  },
];

export default function LibraryManagementAppPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL },
          {
            "@type": "ListItem",
            position: 2,
            name: "Indian Library Management App",
            item: `${SITE_URL}/library-management-app`,
          },
        ],
      },
      {
        "@type": "SoftwareApplication",
        name: "KaroPadhai (Karo Padhai) — Study Library App",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web, Android, iOS",
        areaServed: "IN",
        url: `${SITE_URL}/library-management-app`,
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: "INR",
          lowPrice: "299",
          highPrice: "599",
          offerCount: "2",
        },
      },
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
            <Link href="/features" className="hover:text-foreground transition">All Features</Link>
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

      <article className="max-w-5xl mx-auto px-4 md:px-8 py-14 sm:py-20 space-y-16">
        <section className="space-y-6 max-w-3xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
            Indian Library App • Karo Padhai
          </p>
          <h1
            className="text-balance font-black tracking-[-0.035em] leading-[1.04] text-foreground"
            style={{ fontSize: "clamp(2.25rem, 4.8vw, 3.8rem)" }}
          >
            The study library management app built for India.
          </h1>
          <p className="text-pretty text-base sm:text-lg text-text-muted leading-relaxed">
            Whether you run a 50-seat reading room or a 500-seat multi-floor study hall, <strong className="text-foreground">KaroPadhai (Karo Padhai)</strong> replaces paper registers and messy spreadsheets with one clean workspace—live seat matrix, double-shift tracking, 0% Soundbox UPI fee collection, printable receipts, expenses, staff access control, and WhatsApp reminders.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/signup"
              className="px-7 py-3.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold shadow-lg shadow-rose-600/20 transition"
            >
              Start 21-Day Free Trial →
            </Link>
            <Link
              href="/l/demo-library"
              className="px-7 py-3.5 rounded-full border border-panel-border bg-card-bg hover:border-foreground/25 text-foreground text-sm font-bold transition"
            >
              Try 200-Seat Live Demo ↗
            </Link>
          </div>
        </section>

        <section className="space-y-5">
          <h2 className="text-2xl sm:text-3xl font-black tracking-[-0.025em] text-foreground">
            Paper Register vs. Generic Software vs. KaroPadhai
          </h2>
          <div className="overflow-x-auto rounded-[28px] border border-panel-border bg-card-bg">
            <table className="w-full text-left text-sm min-w-[600px]">
              <thead>
                <tr className="border-b border-panel-border text-xs uppercase tracking-wider text-text-muted">
                  <th className="py-4 px-5 font-extrabold">Capability</th>
                  <th className="py-4 px-5 font-extrabold">Paper Register</th>
                  <th className="py-4 px-5 font-extrabold">Generic Gym / Hotel App</th>
                  <th className="py-4 px-5 font-extrabold text-rose-600 dark:text-rose-400">KaroPadhai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-panel-border">
                {COMPARISON.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-4 px-5 font-bold text-foreground">{row.feature}</td>
                    <td className="py-4 px-5 text-text-muted">{row.paper}</td>
                    <td className="py-4 px-5 text-text-muted">{row.generic}</td>
                    <td className="py-4 px-5 font-bold text-emerald-700 dark:text-emerald-400">{row.karopadhai}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-card-bg border border-panel-border rounded-[28px] p-7 space-y-3">
            <h2 className="text-xl font-black text-foreground">Built for Indian Reading Room Realities</h2>
            <p className="text-sm text-text-muted leading-relaxed">
              Students share seats across morning and evening shifts. Parents pay for siblings from one phone number. Fees arrive in cash or directly on your Paytm/PhonePe Soundbox. KaroPadhai handles every single one of those workflows natively without forcing you to renumber your physical register.
            </p>
          </div>
          <div className="bg-card-bg border border-panel-border rounded-[28px] p-7 space-y-3">
            <h2 className="text-xl font-black text-foreground">Works on Android, iPhone &amp; Desktop</h2>
            <p className="text-sm text-text-muted leading-relaxed">
              Install KaroPadhai as a lightweight (&lt;2MB) app on any reception phone or tablet, or open it on a desktop browser at the front desk. Everything syncs in real time inside your library&apos;s private, isolated locker.
            </p>
          </div>
        </section>

        <section className="rounded-[32px] bg-slate-950 text-white p-8 sm:p-12 text-center space-y-5">
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
            Launch your library on KaroPadhai in 3 minutes
          </h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            Plans start at ₹299/month (up to 100 seats) and ₹599/month (unlimited seats) after a 21-day free trial. No credit card required.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link href="/signup" className="px-7 py-3.5 rounded-full bg-white text-slate-950 font-bold text-sm hover:bg-slate-100 transition">
              Start Free Trial →
            </Link>
            <Link href="/features" className="px-7 py-3.5 rounded-full border border-white/25 text-white font-bold text-sm hover:bg-white/10 transition">
              Explore All Features
            </Link>
          </div>
        </section>
      </article>
    </div>
  );
}
