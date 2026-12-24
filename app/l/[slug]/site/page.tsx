import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import PublicLibrarySite from "@/components/PublicLibrarySite";
import { findLibraryBySlug, getLibrarySettings, DEFAULT_SHIFTS } from "@/lib/tenant";
import { getLibraryPublicUrl, isHiddenDirectorySlug, normalizeCity } from "@/lib/directory";
import { getPublicLibraryReviews } from "@/lib/reviews";
import { getBrandBranchesBySlug } from "@/lib/branches";
import { sortShiftsChronologically } from "@/lib/shifts";
import { SITE_NAME, SITE_URL } from "@/lib/site";

function formatCityDisplay(raw?: string | null): string {
  if (!raw || !raw.trim()) return "India";
  const cleaned = raw
    .split(",")
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(", ");
  return cleaned || "India";
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const library = await findLibraryBySlug(slug);

  if (!library) {
    return {
      title: "Library Not Found",
      robots: { index: false, follow: false },
    };
  }

  const settings = await getLibrarySettings(library.id);
  const config = settings?.website_config || {};
  const city = formatCityDisplay(library.city);
  const totalSeats = settings?.total_seats || 50;
  const shifts = sortShiftsChronologically(
    settings?.shifts_config && settings.shifts_config.length > 0
      ? settings.shifts_config
      : DEFAULT_SHIFTS
  );
  const prices = shifts
    .map((s) => Number(s.base_price || 0))
    .filter((n) => Number.isFinite(n) && n > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;

  const title = `${library.name} — Study Library in ${city}`;
  const description =
    config.tagline?.trim() ||
    `${library.name} in ${city}: ${totalSeats}+ study seats${
      minPrice ? `, flexible shifts starting at ₹${minPrice}/month` : ", flexible shifts"
    }, quiet AC hall & online seat admission. Book your desk today.`;
  const publicUrl = getLibraryPublicUrl(library);
  const ogImage =
    config.hero_image?.trim() && !config.hero_image.startsWith("data:")
      ? config.hero_image.trim()
      : "/images/hero-modern-hall.jpg";
  const shouldNoIndex = isHiddenDirectorySlug(library.slug);

  return {
    title,
    description,
    keywords: [
      library.name,
      `study library in ${city}`,
      `reading room in ${city}`,
      `self study library ${city}`,
      "library seat booking",
      SITE_NAME,
    ],
    alternates: {
      canonical: publicUrl,
    },
    ...(shouldNoIndex ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title: `${title} | ${SITE_NAME}`,
      description,
      url: publicUrl,
      siteName: library.name,
      locale: "en_IN",
      type: "website",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `${library.name} study hall in ${city}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${SITE_NAME}`,
      description,
      images: [ogImage],
    },
  };
}

export default async function LibraryPublicWebsitePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const library = await findLibraryBySlug(slug);

  if (!library) {
    notFound();
  }

  const [settings, reviewSummary, brandData, reqHeaders] = await Promise.all([
    getLibrarySettings(library.id),
    getPublicLibraryReviews(library.id),
    getBrandBranchesBySlug(library.slug),
    headers(),
  ]);
  const host = (reqHeaders.get("host") || "").toLowerCase().split(":")[0].trim();
  const isPlatformRoot =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "karopadhai.com" ||
    host === "www.karopadhai.com" ||
    host.endsWith(".vercel.app");
  const basePath = isPlatformRoot ? `/l/${encodeURIComponent(library.slug)}` : "";
  const config = settings?.website_config || {};
  const city = formatCityDisplay(library.city);

  const shifts = sortShiftsChronologically(
    settings?.shifts_config && settings.shifts_config.length > 0
      ? settings.shifts_config
      : DEFAULT_SHIFTS
  );

  const prices = shifts
    .map((s) => Number(s.base_price || 0))
    .filter((n) => Number.isFinite(n) && n > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : null;
  const publicUrl = getLibraryPublicUrl(library);

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Library",
    name: library.name,
    url: publicUrl,
    description:
      config.about?.trim() ||
      config.tagline?.trim() ||
      `Quiet self-study library in ${city} with dedicated desks and flexible shifts.`,
    address: {
      "@type": "PostalAddress",
      streetAddress: library.address || undefined,
      addressLocality: normalizeCity(library.city)?.name || city,
      addressCountry: "IN",
    },
    image:
      config.hero_image?.trim() && !config.hero_image.startsWith("data:")
        ? `${SITE_URL}${config.hero_image.startsWith("/") ? "" : "/"}${config.hero_image.trim()}`
        : `${SITE_URL}/images/hero-modern-hall.jpg`,
    isAccessibleForFree: false,
  };

  if (library.phone) jsonLd.telephone = library.phone;
  if (minPrice && maxPrice) {
    jsonLd.priceRange = minPrice === maxPrice ? `₹${minPrice}/mo` : `₹${minPrice}–₹${maxPrice}/mo`;
  }
  if (typeof config.latitude === "number" && typeof config.longitude === "number") {
    jsonLd.geo = {
      "@type": "GeoCoordinates",
      latitude: config.latitude,
      longitude: config.longitude,
    };
  }
  if (config.amenities && config.amenities.length > 0) {
    jsonLd.amenityFeature = config.amenities.map((name) => ({
      "@type": "LocationFeatureSpecification",
      name,
      value: true,
    }));
  }
  // Only emit AggregateRating and Review schema from genuine verified student reviews
  if (reviewSummary.count > 0 && reviewSummary.average !== null) {
    jsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: reviewSummary.average,
      reviewCount: reviewSummary.count,
      bestRating: 5,
      worstRating: 1,
    };
    jsonLd.review = reviewSummary.reviews.slice(0, 10).map((rev) => ({
      "@type": "Review",
      author: {
        "@type": "Person",
        name: rev.display_name,
      },
      datePublished: rev.created_at.slice(0, 10),
      ...(rev.title ? { name: rev.title } : {}),
      reviewBody: rev.comment,
      reviewRating: {
        "@type": "Rating",
        ratingValue: rev.rating,
        bestRating: 5,
        worstRating: 1,
      },
    }));
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PublicLibrarySite
        library={{
          name: library.name,
          slug: library.slug,
          city,
          address: library.address ?? null,
          phone: library.phone ?? null,
          logo_url: library.logo_url ?? null,
        }}
        totalSeats={settings?.total_seats || 50}
        shifts={shifts}
        config={config}
        basePath={basePath}
        reviews={reviewSummary.reviews}
        reviewStats={{ count: reviewSummary.count, average: reviewSummary.average }}
        branches={brandData.branches}
        rootBranchId={brandData.rootId}
      />
    </>
  );
}
