import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import HeaderNavbar from "@/lib/HeaderNavbar";
import TenantFooter from "@/lib/TenantFooter";
import AuthGate from "@/lib/AuthGate";
import PWAInstallPrompt from "@/lib/PWAInstallPrompt";
import SWRProvider from "@/lib/SWRProvider";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
});

export const viewport: Viewport = {
  themeColor: "#e11d48",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "KaroPadhai (Karo Padhai) — Indian Study Library Management App",
    template: "%s | KaroPadhai",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Karo Padhai",
    "KaroPadhai",
    "Indian library app",
    "study library app India",
    "library management app India",
    "self study library management system",
    "reading room software India",
    "library seat management app",
    "study hall fee collection UPI",
    "library fee reminder WhatsApp",
    "library attendance and receipts",
    "multi-shift seat booking software",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  manifest: "/manifest.webmanifest",
  applicationName: SITE_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: SITE_NAME,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
  openGraph: {
    title: "KaroPadhai (Karo Padhai) — Indian Study Library Management App",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "KaroPadhai (Karo Padhai)",
    images: [
      {
        url: "/libraryos-logo.png",
        width: 512,
        height: 512,
        alt: "KaroPadhai — Indian Study Library App Logo",
      },
    ],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "KaroPadhai (Karo Padhai) — Indian Study Library Management App",
    description: SITE_DESCRIPTION,
    images: ["/libraryos-logo.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#e11d48" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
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
            }),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (localStorage.theme === 'light' || (!('theme' in localStorage) && !window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                document.documentElement.classList.remove('dark')
              } else {
                document.documentElement.classList.add('dark')
              }
            `,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans relative overflow-x-hidden">
        {/* Glow effect in background */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[1850px] h-[500px] bg-radial from-rose-500/[calc(var(--glow-opacity)*0.7)] via-transparent to-transparent pointer-events-none z-0" />
        
        <HeaderNavbar />
        <main className="w-full flex-1 relative z-10 flex flex-col">
          <SWRProvider>
            <AuthGate>{children}</AuthGate>
          </SWRProvider>
        </main>
        
        <TenantFooter />
        <PWAInstallPrompt />
      </body>
    </html>
  );
}
