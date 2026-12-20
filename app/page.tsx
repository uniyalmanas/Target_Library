import type { Metadata } from "next";
import HomeLandingClient from "@/components/HomeLandingClient";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

const HOME_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: SITE_NAME,
      alternateName: ["Karo Padhai", "karopadhai.com"],
      url: SITE_URL,
      logo: `${SITE_URL}/libraryos-logo.png`,
      areaServed: "IN",
    },
    {
      "@type": "WebSite",
      name: SITE_NAME,
      alternateName: ["Karo Padhai", "karopadhai.com"],
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      inLanguage: "en-IN",
    },
    {
      "@type": "SoftwareApplication",
      name: "KaroPadhai (Karo Padhai)",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Android, iOS",
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      inLanguage: "en-IN",
      areaServed: "IN",
      featureList: [
        "Live study library seat matrix (20 to 500+ seats)",
        "Double-shift clash prevention",
        "0% commission Soundbox UPI fee collection",
        "Daily fee collection ledger and printable receipts",
        "Members list with Joined This Month and Left This Month reports",
        "Overdue and late-fee 3-tier urgency tracker",
        "Zero-cost WhatsApp renewal reminders",
        "Expenses and real net profit (P&L) ledger",
        "Owner vs. Staff role separation and audit logs",
        "Door QR self-admission and branded library subdomains",
      ],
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

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(HOME_JSON_LD) }}
      />
      <HomeLandingClient />
    </>
  );
}
