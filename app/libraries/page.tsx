import type { Metadata } from "next";
import Link from "next/link";
import LibraryDirectorySection from "@/components/LibraryDirectorySection";
import {
  fetchPublicLibraries,
  getLibraryMinPrice,
  getLibraryPublicUrl,
  groupLibrariesByCity,
} from "@/lib/directory";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Find Study Libraries & Reading Rooms Near You in India",
  description:
    "Discover verified self-study libraries, quiet reading rooms, and study spaces near you in India on KaroPadhai (Karo Padhai). Compare monthly fees, seat counts, shift timings, and book online.",
  keywords: [
    "libraries near me",
    "study library near me",
    "reading room near me",
    "study space India",
    "libraries in Dehradun",
    "Karo Padhai",
    "KaroPadhai",
  ],
  alternates: { canonical: "/libraries" },
  openGraph: {
    title: "Find Study Libraries & Reading Rooms Near You | KaroPadhai",
    description:
      "Search verified study libraries and reading rooms across India by city or current location. Inspect fees, shifts, and seat counts before joining.",
    url: `${SITE_URL}/libraries`,
    siteName: "KaroPadhai (Karo Padhai)",
    locale: "en_IN",
    type: "website",
  },
};

export default async function LibrariesHubPage() {
  const libraries = await fetchPublicLibraries();
  const cities = groupLibrariesByCity(libraries);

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
            name: "Study Libraries in India",
            item: `${SITE_URL}/libraries`,
          },
        ],
      },
      {
        "@type": "ItemList",
        name: "Verified Study Libraries & Reading Rooms on KaroPadhai",
        numberOfItems: libraries.length,
        itemListElement: libraries.slice(0, 50).map((lib, idx) => {
          const minPrice = getLibraryMinPrice(lib);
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
                addressLocality: lib.city || "India",
                streetAddress: lib.address || undefined,
                addressCountry: "IN",
              },
              ...(minPrice ? { priceRange: `From ₹${minPrice}/mo` } : {}),
            },
          };
        }),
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

      <main className="max-w-6xl mx-auto px-4 md:px-8 pt-14 pb-20 space-y-12">
        <section className="space-y-4 max-w-3xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
            Karo Padhai • India Study Directory
          </p>
          <h1
            className="text-balance font-black tracking-[-0.035em] leading-[1.04] text-foreground"
            style={{ fontSize: "clamp(2.2rem, 4.8vw, 3.7rem)" }}
          >
            Study libraries &amp; reading rooms near you.
          </h1>
          <p className="text-pretty text-base text-text-muted leading-relaxed">
            Browse verified self-study halls across India, use <strong className="text-foreground">Near Me</strong> to find quiet desks close to home, compare shift fees, and book online.
          </p>
        </section>

        {/* Browse by City (Dynamic SEO City Links) */}
        {cities.length > 0 && (
          <section aria-labelledby="cities-heading" className="space-y-4">
            <h2 id="cities-heading" className="text-lg font-black tracking-tight text-foreground">
              Browse Study Libraries by City
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {cities.map((bucket) => (
                <Link
                  key={bucket.slug}
                  href={`/libraries/${encodeURIComponent(bucket.slug)}`}
                  className="group bg-card-bg border border-panel-border hover:border-rose-500/40 rounded-[24px] p-5 flex items-center justify-between gap-4 transition shadow-xs"
                >
                  <div>
                    <div className="text-base font-black text-foreground group-hover:text-rose-600 dark:group-hover:text-rose-400 transition">
                      Libraries in {bucket.name}
                    </div>
                    <div className="text-xs text-text-muted mt-0.5 tabular-nums">
                      {bucket.libraries.length} verified study {bucket.libraries.length === 1 ? "library" : "libraries"}
                    </div>
                  </div>
                  <span className="text-sm font-black text-text-muted group-hover:translate-x-0.5 transition" aria-hidden="true">
                    →
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Interactive Search + Near Me Directory */}
        <LibraryDirectorySection />

        {/* Owner CTA */}
        <section className="rounded-[32px] bg-slate-950 text-white p-8 sm:p-12 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
            Own a study library or reading room?
          </h2>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            List your hall in your city directory, get your own short <code className="font-mono text-amber-300">yourname.karopadhai.com</code> website, and manage seats &amp; fees free for 21 days.
          </p>
          <Link
            href="/signup"
            className="inline-flex px-7 py-3.5 rounded-full bg-white text-slate-950 font-bold text-sm hover:bg-slate-100 transition"
          >
            List Your Library Free →
          </Link>
        </section>
      </main>
    </div>
  );
}
