import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
  description: `${SITE_NAME} refund and cancellation policy.`,
  alternates: { canonical: "/refund" },
};

export default function RefundPage() {
  return (
    <main className="min-h-screen bg-background text-foreground px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Legal</p>
          <h1 className="text-3xl font-black tracking-tight">Refund & Cancellation Policy</h1>
          <p className="text-sm text-text-muted">Last updated: {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>
        </div>

        <div className="bg-card-bg border border-panel-border rounded-3xl p-6 space-y-5 text-sm text-text-muted leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">1. Free trial</h2>
            <p>{SITE_NAME} offers a free trial (currently 21 days) so you can evaluate the product before paying. No payment is required during the trial.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">2. Subscriptions</h2>
            <p>Paid plans are billed in advance for the selected period. Unless otherwise agreed in writing, subscription fees are non-refundable once a billing period has started, except where required by law or in cases of duplicate/incorrect charges.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">3. Cancellation</h2>
            <p>You can cancel renewal at any time by contacting support. After cancellation or expiry, workspace access may be limited, but your data is preserved for a reasonable period unless you request deletion.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">4. Billing issues</h2>
            <p>If you believe you were charged incorrectly, email <a className="text-rose-600 dark:text-rose-400 underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> within 7 days of payment with your workspace slug, payment date, and UTR/reference number. We will review and respond promptly.</p>
          </section>
        </div>

        <div className="text-xs text-text-muted flex flex-wrap gap-3">
          <Link href="/terms" className="hover:text-text-main underline">Terms</Link>
          <Link href="/privacy" className="hover:text-text-main underline">Privacy</Link>
          <Link href="/contact" className="hover:text-text-main underline">Contact</Link>
        </div>
      </div>
    </main>
  );
}
