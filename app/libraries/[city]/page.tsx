import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  cityToSlug,
  fetchPublicLibraries,
  getDirectorySettings,
  getLibraryMinPrice,
  getLibraryPublicUrl,
  groupLibrariesByCity,
} from "@/lib/directory";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ city: string }>;
}): Promise<Metadata> {
  const { city } = await params;
  const slug = cityToSlug(decodeURIComponent(city));
  const libraries = await fetchPublicLibraries();
  const cities = groupLibrariesByCity(libraries);
  const bucket = cities.find((c) => c.slug === slug);

  if (!bucket) {
    return {
      title: "Study Libraries Directory",
      robots: { index: false, follow: true },
    };
  }

  const prices = bucket.libraries
    .map((l) => getLibraryMinPrice(l))
    .filter((p): p is number => typeof p === "number" && p > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;
  const count = bucket.libraries.length;
  const title = `Best Study Libraries & Reading Rooms in ${bucket.name} (${count}+)`;
  const description = `Compare ${count} verified self-study ${count === 1 ? "library" : "libraries"} and reading rooms in ${bucket.name} on KaroPadhai (Karo Padhai).${
    minPrice ? ` Monthly fees starting from ₹${minPrice},` : ""
  } flexible shifts, AC halls, and online seat booking.`;

  return {
    title,
    description,
    keywords: [
      `libraries in ${bucket.name}`,
      `study library in ${bucket.name}`,
      `reading room in ${bucket.name}`,
      `self study space ${bucket.name}`,
      `library near me ${bucket.name}`,
      "Karo Padhai",
      "KaroPadhai",
    ],
    alternates: { canonical: `/libraries/${bucket.slug}` },
    openGraph: {
      title: `${title} | ${SITE_NAME}`,
      description,
      url: `${SITE_URL}/libraries/${bucket.slug}`,
      siteName: "KaroPadhai (Karo Padhai)",
      locale: "en_IN",
      type: "website",
    },
  };
}

export default async function CityLibrariesPage({
  params,
}: {
  params: Promise<{ city: string }>;
}) {
  const { city } = await params;
  const slug = cityToSlug(decodeURIComponent(city));
  const allLibraries = await fetchPublicLibraries();
  const cities = groupLibrariesByCity(allLibraries);
  const bucket = cities.find((c) => c.slug === slug);

  if (!bucket) {
    notFound();
  }

  const prices = bucket.libraries
    .map((l) => getLibraryMinPrice(l))
    .filter((p): p is number => typeof p === "number" && p > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;
  const totalSeatsAcrossCity = bucket.libraries.reduce(
    (sum, lib) => sum + (getDirectorySettings(lib)?.total_seats || 0),
    0
  );

  const cityFaqs = [
    {
      q: `How much does a study library in ${bucket.name} cost per month?`,
      a: minPrice
        ? `Listed study libraries in ${bucket.name} on KaroPadhai start from ₹${minPrice}/month, depending on morning, evening, or full-day shift timings.`
        : `Monthly fees vary by shift duration (morning, evening, or full day). Open any library page above to compare exact shift pricing.`,
    },
    {
      q: `How do I book a seat in a reading room in ${bucket.name}?`,
      a: `Pick any verified study library in ${bucket.name} above, click "Book Seat", choose your shift, and submit your request online in under a minute.`,
    },
    {
      q: `How can I list my ${bucket.name} study library on KaroPadhai?`,
      a: `Register at karopadhai.com/signup for a 21-day free trial. You'll get a short branded website, live seat dashboard, 0% Soundbox UPI billing, and an automatic listing on this ${bucket.name} page.`,
    },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Libraries", item: `${SITE_URL}/libraries` },
          {
            "@type": "ListItem",
            position: 3,
            name: `Libraries in ${bucket.name}`,
            item: `${SITE_URL}/libraries/${bucket.slug}`,
          },
        ],
      },
      {
        "@type": "ItemList",
        name: `Study Libraries & Reading Rooms in ${bucket.name}`,
        numberOfItems: bucket.libraries.length,
        itemListElement: bucket.libraries.map((lib, idx) => {
          const libMin = getLibraryMinPrice(lib);
          return {
            "@type": "ListItem",
            position: idx + 1,
            url: getLibraryPublicUrl(lib),
            item: {
              "@type": "Library",
              name: lib.name,
              url: getLibraryPublicUrl(lib),
              address: {
                "@type": "PostalAddress",
                streetAddress: lib.address || undefined,
                addressLocality: bucket.name,
                addressCountry: "IN",
              },
              ...(libMin ? { priceRange: `From ₹${libMin}/mo` } : {}),
            },
          };
        }),
      },
      {
        "@type": "FAQPage",
        mainEntity: cityFaqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  const otherCities = cities.filter((c) => c.slug !== bucket.slug);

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
            <Link href="/libraries" className="hover:text-foreground transition">All Cities</Link>
            <Link href="/library-management-app" className="hover:text-foreground transition">For Owners</Link>
            <Link href="/features" className="hover:text-foreground transition">Features</Link>
            <Link href="/contact" className="hover:text-foreground transition">Support</Link>
          </nav>
          <Link
            href="/signup"
            className="px-4 py-2 rounded-full bg-foreground text-background text-xs font-bold hover:opacity-90 transition whitespace-nowrap"
          >
            List Your Library
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 md:px-8 py-14 space-y-14">
        {/* Breadcrumb + Hero */}
        <section className="space-y-5 max-w-3xl">
          <nav aria-label="Breadcrumb" className="text-xs text-text-muted flex items-center gap-2">
            <Link href="/" className="hover:text-foreground transition">KaroPadhai</Link>
            <span aria-hidden="true">/</span>
            <Link href="/libraries" className="hover:text-foreground transition">Libraries</Link>
            <span aria-hidden="true">/</span>
            <span className="text-foreground font-semibold">{bucket.name}</span>
          </nav>

          <h1
            className="text-balance font-black tracking-[-0.035em] leading-[1.05] text-foreground"
            style={{ fontSize: "clamp(2.1rem, 4.5vw, 3.5rem)" }}
          >
            Study libraries &amp; reading rooms in {bucket.name}.
          </h1>
          <p className="text-pretty text-base text-text-muted leading-relaxed">
            Compare <strong className="text-foreground">{bucket.libraries.length}</strong> verified self-study{" "}
            {bucket.libraries.length === 1 ? "library" : "libraries"} in {bucket.name}
            {totalSeatsAcrossCity > 0 ? ` with ${totalSeatsAcrossCity}+ total desks` : ""}
            {minPrice ? `, monthly plans starting from ₹${minPrice}` : ""}. Book your preferred shift online on KaroPadhai (Karo Padhai).
          </p>
        </section>

        {/* City Library Cards (Full SSR HTML for Google!) */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {bucket.libraries.map((lib) => {
            const sett = getDirectorySettings(lib);
            const totalSeats = sett?.total_seats || null;
            const shifts = Array.isArray(sett?.shifts_config) ? sett.shifts_config : [];
            const libMinPrice = getLibraryMinPrice(lib);
            const siteUrl = getLibraryPublicUrl(lib);
            const isVerified = lib.subscription_status === "active";

            return (
              <article
                key={lib.id || lib.slug}
                className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-xs hover:border-foreground/20 transition"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {lib.logo_url ? (
                        <img
                          src={lib.logo_url}
                          alt={lib.name}
                          loading="lazy"
                          width={52}
                          height={52}
                          className="w-13 h-13 rounded-2xl object-cover border border-panel-border bg-white shrink-0"
                        />
                      ) : (
                        <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-rose-600 to-amber-500 text-white font-black text-base flex items-center justify-center shrink-0">
                          {lib.name.replace(/^the\s+/i, "").slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-lg font-black text-foreground truncate">{lib.name}</h2>
                          {isVerified && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase">
                              ✓ Verified
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-muted mt-0.5">{lib.city || bucket.name}</p>
                      </div>
                    </div>

                    {libMinPrice && (
                      <div className="text-right shrink-0">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-text-muted block">From</span>
                        <span className="text-lg font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          ₹{libMinPrice}
                        </span>
                      </div>
                    )}
                  </div>

                  {lib.address && lib.address.trim() && (
                    <p className="text-xs text-text-muted leading-relaxed bg-background/70 border border-panel-border/60 rounded-2xl px-4 py-3">
                      {lib.address}
                    </p>
                  )}

                  <div className="flex items-center gap-2 flex-wrap text-xs font-bold">
                    {totalSeats && (
                      <span className="px-3 py-1 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 tabular-nums">
                        {totalSeats} Seats
                      </span>
                    )}
                    {shifts.length > 0 && (
                      <span className="px-3 py-1 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 tabular-nums">
                        {shifts.length} Shift{shifts.length === 1 ? "" : "s"}
                      </span>
                    )}
                    {lib.subdomain && (
                      <span className="px-3 py-1 rounded-full bg-neutral-500/8 text-text-muted font-mono text-[11px]">
                        {lib.subdomain}.karopadhai.com
                      </span>
                    )}
                  </div>

                  {shifts.length > 0 && (
                    <div className="divide-y divide-panel-border/60 border-t border-panel-border/60 pt-2">
                      {shifts.slice(0, 4).map((s) => (
                        <div key={s.id || s.name} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-foreground">{s.name}</span>
                          <span className="font-mono font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                            {s.base_price ? `₹${s.base_price}/mo` : "—"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5 pt-3 border-t border-panel-border">
                  <a
                    href={siteUrl}
                    className="flex-1 text-center px-4 py-3 rounded-full border border-panel-border bg-background hover:border-foreground/25 text-xs font-bold text-foreground transition"
                  >
                    Visit Site ↗
                  </a>
                  <Link
                    href={`/l/${encodeURIComponent(lib.slug)}/join`}
                    className="flex-1 text-center px-4 py-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition"
                  >
                    Book Seat →
                  </Link>
                </div>
              </article>
            );
          })}
        </section>

        {/* City FAQ */}
        <section className="mwg-accordion max-w-3xl space-y-5">
          <h2 className="text-2xl font-black tracking-tight text-foreground">
            Frequently Asked Questions — {bucket.name} Libraries
          </h2>
          <div className="divide-y divide-panel-border border-y border-panel-border">
            {cityFaqs.map((f, idx) => (
              <details key={f.q} open={idx === 0}>
                <summary className="py-4 px-1 text-sm sm:text-base font-bold text-foreground">
                  <svg className="mwg-chevron text-rose-600 dark:text-rose-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                  <span>{f.q}</span>
                </summary>
                <div className="pb-4 pl-[2rem] text-sm text-text-muted leading-relaxed">{f.a}</div>
              </details>
            ))}
          </div>
        </section>

        {otherCities.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-black text-foreground">Explore Other Cities</h2>
            <div className="flex flex-wrap gap-2">
              {otherCities.map((c) => (
                <Link
                  key={c.slug}
                  href={`/libraries/${encodeURIComponent(c.slug)}`}
                  className="px-4 py-2 rounded-full border border-panel-border bg-card-bg hover:border-foreground/25 text-xs font-bold transition"
                >
                  Libraries in {c.name} ({c.libraries.length})
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Owner Listing Banner */}
        <section className="rounded-[32px] bg-slate-950 text-white p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Run a reading room in {bucket.name}?
            </h2>
            <p className="text-sm text-slate-300">
              Get listed here automatically and manage seats, 0% UPI fees &amp; WhatsApp reminders free for 21 days.
            </p>
          </div>
          <Link
            href="/signup"
            className="px-7 py-3.5 rounded-full bg-white text-slate-950 font-bold text-sm hover:bg-slate-100 transition text-center whitespace-nowrap"
          >
            List Your Library →
          </Link>
        </section>
      </main>
    </div>
  );
}
