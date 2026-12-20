import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `${SITE_NAME} terms of service for library owners and staff.`,
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-background text-foreground px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Legal</p>
          <h1 className="text-3xl font-black tracking-tight">Terms of Service</h1>
          <p className="text-sm text-text-muted">Last updated: {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>
        </div>

        <div className="bg-card-bg border border-panel-border rounded-3xl p-6 space-y-5 text-sm text-text-muted leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">1. Service</h2>
            <p>{SITE_NAME} provides a software workspace for study libraries to manage seats, admissions, members, receipts, dues, and related operations. The service is intended for library owners and their authorized staff.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">2. Accounts & responsibility</h2>
            <p>You are responsible for maintaining the confidentiality of owner/staff credentials, for all activity under your workspace, and for ensuring the accuracy of data you enter (including student records and payments).</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">3. Acceptable use</h2>
            <p>You must not misuse the service, attempt unauthorized access, disrupt other tenants, or upload unlawful content. You must have a lawful basis to store student/member information in your workspace.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">4. Trials, plans, and access</h2>
            <p>New workspaces may start on a free trial (currently 21 days unless stated otherwise). After trial expiry or non-payment, workspace access may be limited until the plan is activated. Your data is retained unless removal is required by law or requested by the account owner.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">5. Availability & changes</h2>
            <p>We aim for reliable service but do not guarantee uninterrupted availability. Features and pricing may change with reasonable notice on the product or website.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">6. Contact</h2>
            <p>For questions about these terms, contact <a className="text-rose-600 dark:text-rose-400 underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
          </section>
        </div>

        <div className="text-xs text-text-muted flex flex-wrap gap-3">
          <Link href="/privacy" className="hover:text-text-main underline">Privacy</Link>
          <Link href="/refund" className="hover:text-text-main underline">Refund Policy</Link>
          <Link href="/contact" className="hover:text-text-main underline">Contact</Link>
        </div>
      </div>
    </main>
  );
}
