import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SITE_URL, SUPPORT_EMAIL, SUPPORT_WHATSAPP_DISPLAY, whatsappLink } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact & Support",
  description: `Contact ${SITE_NAME} support for onboarding, billing, and account help.`,
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  const wa = whatsappLink("Hi KaroPadhai Support, I need help with my library workspace.");
  return (
    <div className="min-h-screen bg-background text-foreground px-4 md:px-8 py-12 sm:py-16">
      <div className="max-w-3xl mx-auto space-y-10">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-bold text-text-muted hover:text-foreground transition">
            <span aria-hidden="true">←</span>
            <span>Back to {SITE_NAME}</span>
          </Link>
          <span className="text-[11px] font-mono text-text-muted">{SITE_URL.replace(/^https?:\/\//, "")}</span>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
            Support &amp; Onboarding
          </p>
          <h1
            className="text-balance font-black tracking-[-0.035em] leading-[1.06] text-foreground"
            style={{ fontSize: "clamp(2rem, 4.2vw, 3rem)" }}
          >
            How can we help your library?
          </h1>
          <p className="text-pretty text-sm sm:text-base text-text-muted leading-relaxed max-w-xl">
            Reach out for workspace setup, short subdomain activation, billing questions, or account recovery.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-7 space-y-3 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="m22 7-10 6L2 7" />
              </svg>
            </div>
            <div className="text-base font-black text-foreground">Email support</div>
            <p className="text-xs text-text-muted leading-relaxed">Best for account recovery, billing receipts, and data requests.</p>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex text-sm font-bold text-rose-600 dark:text-rose-400 hover:underline font-mono">
              {SUPPORT_EMAIL}
            </a>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-7 space-y-3 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div className="text-base font-black text-foreground">WhatsApp onboarding</div>
            <p className="text-xs text-text-muted leading-relaxed">Fastest way to get help during your 21-day free trial.</p>
            {wa ? (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition">
                {SUPPORT_WHATSAPP_DISPLAY || "Chat on WhatsApp"} →
              </a>
            ) : (
              <p className="text-xs text-text-muted">Please use email support above for the fastest response.</p>
            )}
          </div>
        </div>

        <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-7 space-y-3">
          <div className="text-sm font-black text-foreground">Before contacting support</div>
          <ul className="text-sm text-text-muted space-y-2 list-disc pl-5 leading-relaxed">
            <li>Include your library name and subdomain (e.g. <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-background border border-panel-border">yourname.karopadhai.com</code>).</li>
            <li>For billing, include the UPI UTR/reference number and payment date.</li>
            <li>For account recovery, write from your registered owner email when possible.</li>
          </ul>
        </div>

        <div className="pt-4 border-t border-panel-border text-xs text-text-muted flex flex-wrap items-center gap-5">
          <Link href="/terms" className="hover:text-foreground transition">Terms</Link>
          <Link href="/privacy" className="hover:text-foreground transition">Privacy</Link>
          <Link href="/refund" className="hover:text-foreground transition">Refund Policy</Link>
          <Link href="/signup" className="text-rose-600 dark:text-rose-400 font-bold hover:underline ml-auto">Start 21-Day Free Trial →</Link>
        </div>
      </div>
    </div>
  );
}
