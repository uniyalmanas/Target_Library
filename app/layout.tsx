import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import HeaderNavbar from "@/lib/HeaderNavbar";
import TenantFooter from "@/lib/TenantFooter";
import AuthGate from "@/lib/AuthGate";
import PWAInstallPrompt from "@/lib/PWAInstallPrompt";
import SWRProvider from "@/lib/SWRProvider";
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
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://library-ms-three.vercel.app"),
  title: {
    default: "LibraryOS • Modern Operating System for Study Libraries",
    template: "%s | LibraryOS",
  },
  description: "Modern Operating System for Study Libraries, Seat Allocations & Dues Tracking",
  manifest: "/manifest.webmanifest",
  applicationName: "LibraryOS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "LibraryOS",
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
    title: "LibraryOS • Modern Operating System for Study Libraries",
    description: "Automate seat management, WhatsApp due fees alerts, and walk-in admissions for Indian study libraries.",
    url: "https://library-ms-three.vercel.app",
    siteName: "LibraryOS",
    images: [
      {
        url: "/libraryos-logo.png",
        width: 512,
        height: 512,
        alt: "LibraryOS App Logo",
      },
    ],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "LibraryOS • Modern Operating System for Study Libraries",
    description: "Automate seat management, WhatsApp due fees alerts, and walk-in admissions for Indian study libraries.",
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
