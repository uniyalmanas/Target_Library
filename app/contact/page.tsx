import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SITE_URL, SUPPORT_EMAIL, SUPPORT_WHATSAPP_DISPLAY, whatsappLink } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact & Support",
  description: `Contact ${SITE_NAME} support for onboarding, billing, and account help.`,
};

export default function ContactPage() {
  const wa = whatsappLink("Hi KaroPadhai Support, I need help with my library workspace.");
  return (
    <main className="min-h-screen bg-background text-foreground px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Support</p>
          <h1 className="text-3xl font-black tracking-tight">Contact {SITE_NAME}</h1>
          <p className="text-sm text-text-muted">We help library owners with onboarding, workspace setup, billing, and account recovery.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="bg-card-bg border border-panel-border rounded-3xl p-5 space-y-2">
            <div className="text-sm font-extrabold">Email support</div>
            <p className="text-xs text-text-muted">Best for account, billing, and data requests.</p>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex text-sm font-bold text-rose-600 dark:text-rose-400 hover:underline">
              {SUPPORT_EMAIL}
            </a>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-3xl p-5 space-y-2">
            <div className="text-sm font-extrabold">WhatsApp support</div>
            <p className="text-xs text-text-muted">Quick help for onboarding and trial setup.</p>
            {wa ? (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex text-sm font-bold text-emerald-600 dark:text-emerald-400 hover:underline">
                {SUPPORT_WHATSAPP_DISPLAY || "WhatsApp Support"}
              </a>
            ) : (
              <p className="text-xs text-text-muted">WhatsApp support will be published on the official domain. Please use email for now.</p>
            )}
          </div>
        </div>

        <div className="bg-card-bg border border-panel-border rounded-3xl p-5 space-y-3">
          <div className="text-sm font-extrabold">Before contacting support</div>
          <ul className="text-xs text-text-muted space-y-1.5 list-disc pl-5">
            <li>Include your library name and workspace slug (example: <span className="font-mono">/l/your-library</span>).</li>
            <li>For billing, include the UPI UTR/reference and payment date.</li>
            <li>For account recovery, contact from your registered owner email when possible.</li>
          </ul>
        </div>

        <div className="text-xs text-text-muted flex flex-wrap gap-3">
          <Link href="/terms" className="hover:text-text-main underline">Terms</Link>
          <Link href="/privacy" className="hover:text-text-main underline">Privacy</Link>
          <Link href="/refund" className="hover:text-text-main underline">Refund Policy</Link>
          <span className="text-text-muted/60">{SITE_URL.replace(/^https?:\/\//, "")}</span>
        </div>
      </div>
    </main>
  );
}
