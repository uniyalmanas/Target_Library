import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${SITE_NAME} collects and handles data.`,
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-background text-foreground px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Legal</p>
          <h1 className="text-3xl font-black tracking-tight">Privacy Policy</h1>
          <p className="text-sm text-text-muted">Last updated: {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>
        </div>

        <div className="bg-card-bg border border-panel-border rounded-3xl p-6 space-y-5 text-sm text-text-muted leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">1. Who this applies to</h2>
            <p>This policy explains how {SITE_NAME} handles information for library owners/staff who use the platform and for students/members whose records are added to a library workspace by that library.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">2. Information we process</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Library account data: library name, slug, city, contact details, owner/staff login details (passwords stored in hashed form where applicable).</li>
              <li>Member/student records entered by the library: name, phone, seat/shift, subscription dates, receipts, fee/payment references (including UTR), and optional ID details such as Aadhaar when provided by the library.</li>
              <li>Technical data: basic logs, device/browser info, and cookies/local storage needed for authentication and app functionality.</li>
            </ul>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">3. How we use information</h2>
            <p>To provide workspace access, manage seats/admissions/fees, send operational communications (like OTPs or alerts configured by the workspace), prevent abuse, support customers, and improve the service.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">4. Sharing</h2>
            <p>We do not sell personal data. Data may be processed by infrastructure providers used to run the service (hosting, database, email delivery) only as needed to operate {SITE_NAME}. Library owners control the member records they add to their workspace.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">5. Security & retention</h2>
            <p>We use reasonable technical and organizational measures (role-based access, authenticated APIs, secret-managed server configuration). Data is retained while the workspace is active or as needed for legitimate business/legal purposes. Owners may request export or deletion support.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-text-main">6. Your choices</h2>
            <p>Library owners can update workspace data from the app. For privacy requests, contact <a className="text-rose-600 dark:text-rose-400 underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from the registered owner email.</p>
          </section>
        </div>

        <div className="text-xs text-text-muted flex flex-wrap gap-3">
          <Link href="/terms" className="hover:text-text-main underline">Terms</Link>
          <Link href="/refund" className="hover:text-text-main underline">Refund Policy</Link>
          <Link href="/contact" className="hover:text-text-main underline">Contact</Link>
        </div>
      </div>
    </main>
  );
}
