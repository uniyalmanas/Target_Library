"use client";

import { useState } from "react";
import Link from "next/link";
import { SITE_URL } from "@/lib/site";

interface PartnerInfo {
  id: string;
  partner_code: string;
  name: string;
  phone: string;
  email: string | null;
  upi_id: string | null;
  city: string | null;
  status: string;
}

interface PartnerSummary {
  tier: "standard" | "growth";
  active_paying_referrals: number;
  growth_threshold: number;
  commission_duration_months: number;
  total_referrals: number;
  total_earned: number;
  total_paid: number;
  pending_payout: number;
}

interface PartnerReferral {
  id: string;
  library_slug: string;
  library_name: string;
  attributed_at: string;
  first_paid_at: string | null;
  commission_ends_at: string | null;
  status: string;
}

interface PartnerCommission {
  id: string;
  billing_month: string;
  plan_amount: number;
  tier_applied: string;
  commission_amount: number;
  status: string;
  paid_at: string | null;
}

export default function PartnerProgrammePage() {
  const [mode, setMode] = useState<"join" | "login">("join");

  // Join state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [upiId, setUpiId] = useState("");
  const [city, setCity] = useState("");
  const [passcode, setPasscode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [createdPartner, setCreatedPartner] = useState<PartnerInfo | null>(null);

  // Login / Dashboard state
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPasscode, setLoginPasscode] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<{
    partner: PartnerInfo;
    summary: PartnerSummary;
    referrals: PartnerReferral[];
    commissions: PartnerCommission[];
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setJoinError(null);
    try {
      const res = await fetch("/api/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          upi_id: upiId.trim() || null,
          city: city.trim() || null,
          passcode: passcode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to register");
      setCreatedPartner(data.partner);
    } catch (err: unknown) {
      setJoinError(err instanceof Error ? err.message : "Failed to register");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const raw = loginIdentifier.trim();
      const isCode = raw.toUpperCase().startsWith("KP-");
      const param = isCode
        ? `code=${encodeURIComponent(raw.toUpperCase())}`
        : `phone=${encodeURIComponent(raw)}`;
      const res = await fetch(
        `/api/partners?${param}&passcode=${encodeURIComponent(loginPasscode.trim())}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid credentials");
      setDashboard(data);
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoggingIn(false);
    }
  };

  const activeCode = dashboard?.partner.partner_code || createdPartner?.partner_code || "";
  const referralUrl = activeCode ? `${SITE_URL}/signup?ref=${encodeURIComponent(activeCode)}` : "";

  const copyReferralLink = () => {
    if (!referralUrl) return;
    navigator.clipboard.writeText(referralUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-panel-border bg-card-bg/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <Link href="/" className="font-black text-base tracking-tight flex items-center gap-2">
            <span className="text-rose-600">Karo Padhai</span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              Partner Programme
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/signup"
              className="px-3 py-1.5 rounded-xl border border-panel-border text-xs font-bold hover:bg-neutral-500/10 transition"
            >
              Launch a Library
            </Link>
            <Link
              href="/"
              className="px-3 py-1.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold"
            >
              Home
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-10 space-y-10">
        {/* Hero */}
        <section className="text-center max-w-3xl mx-auto space-y-4">
          <span className="inline-block text-[11px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            Karo Padhai – Official Partner Programme
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            Earn Recurring Monthly Commissions Introducing Study Libraries
          </h1>
          <p className="text-sm text-text-muted leading-relaxed">
            Introduce library owners to Karo Padhai and earn recurring commissions for up to{" "}
            <strong className="text-foreground">24 months</strong> on every active, paying referred library.
          </p>
        </section>

        {/* Commission Tiers */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Standard Partner</h2>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                1 – 24 Active Referrals
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-4 rounded-2xl bg-background border border-panel-border">
                <p className="text-[11px] font-bold text-text-muted uppercase">₹299 Plan</p>
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  ₹75<span className="text-xs font-semibold text-text-muted">/mo</span>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-background border border-panel-border">
                <p className="text-[11px] font-bold text-text-muted uppercase">₹599 Plan</p>
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  ₹150<span className="text-xs font-semibold text-text-muted">/mo</span>
                </p>
              </div>
            </div>
            <p className="text-xs text-text-muted">
              Paid monthly for up to 24 months per referred library starting from their first successful subscription payment.
            </p>
          </div>

          <div className="bg-card-bg border-2 border-rose-500/40 rounded-3xl p-6 shadow-sm space-y-4 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Growth Partner</h2>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                25+ Active Paying Referrals
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-4 rounded-2xl bg-background border border-panel-border">
                <p className="text-[11px] font-bold text-text-muted uppercase">₹299 Plan</p>
                <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
                  ₹100<span className="text-xs font-semibold text-text-muted">/mo</span>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-background border border-panel-border">
                <p className="text-[11px] font-bold text-text-muted uppercase">₹599 Plan</p>
                <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
                  ₹200<span className="text-xs font-semibold text-text-muted">/mo</span>
                </p>
              </div>
            </div>
            <p className="text-xs text-text-muted">
              Unlocks after 25 active, verified, paying referrals—and applies to{" "}
              <strong className="text-foreground">all qualifying active referrals</strong>.
            </p>
          </div>
        </section>

        {/* Partner Portal: Join / Login / Dashboard */}
        <section className="bg-card-bg border border-panel-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          {!dashboard && !createdPartner ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-panel-border pb-4">
                <div>
                  <h2 className="text-xl font-black">Partner Portal</h2>
                  <p className="text-xs text-text-muted mt-0.5">
                    Get your unique referral link instantly or sign in to view your monthly statements.
                  </p>
                </div>
                <div className="flex bg-background border border-panel-border rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setMode("join")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      mode === "join"
                        ? "bg-rose-600 text-white"
                        : "text-text-muted hover:text-foreground"
                    }`}
                  >
                    Join as Partner
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("login")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      mode === "login"
                        ? "bg-rose-600 text-white"
                        : "text-text-muted hover:text-foreground"
                    }`}
                  >
                    Partner Login
                  </button>
                </div>
              </div>

              {mode === "join" ? (
                <form onSubmit={handleJoin} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {joinError && (
                    <div className="sm:col-span-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold">
                      {joinError}
                    </div>
                  )}
                  <div>
                    <label className="text-[11px] font-bold text-text-muted uppercase block mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-text-muted uppercase block mb-1">
                      Mobile Number (10 digits) *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="9876543210"
                      className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-text-muted uppercase block mb-1">
                      Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="rahul@example.com"
                      className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-text-muted uppercase block mb-1">
                      UPI ID for Monthly Payouts
                    </label>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="rahul@okicici"
                      className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-text-muted uppercase block mb-1">
                      City
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Jaipur"
                      className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-text-muted uppercase block mb-1">
                      Dashboard Passcode (Min 4 chars) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="Set a secret passcode"
                      className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2 pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold transition disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? "Creating Partner Code..." : "Generate My Partner Code →"}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  {loginError && (
                    <div className="sm:col-span-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold">
                      {loginError}
                    </div>
                  )}
                  <div>
                    <label className="text-[11px] font-bold text-text-muted uppercase block mb-1">
                      Partner Code or 10-Digit Phone
                    </label>
                    <input
                      type="text"
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="KP-RAHUL1234 or 9876543210"
                      className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-text-muted uppercase block mb-1">
                      Passcode
                    </label>
                    <input
                      type="password"
                      required
                      value={loginPasscode}
                      onChange={(e) => setLoginPasscode(e.target.value)}
                      placeholder="••••"
                      className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loggingIn}
                    className="px-6 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    {loggingIn ? "Loading..." : "View My Dashboard"}
                  </button>
                </form>
              )}
            </>
          ) : createdPartner && !dashboard ? (
            <div className="space-y-4 text-center py-4">
              <div className="text-3xl">🎉</div>
              <h2 className="text-2xl font-black">Welcome, {createdPartner.name}!</h2>
              <p className="text-xs text-text-muted">
                Your official Karo Padhai Partner Code is{" "}
                <strong className="font-mono text-rose-600 dark:text-rose-400">
                  {createdPartner.partner_code}
                </strong>
              </p>
              <div className="max-w-xl mx-auto p-3 rounded-2xl bg-background border border-panel-border flex items-center justify-between gap-2">
                <span className="text-xs font-mono truncate">{referralUrl}</span>
                <button
                  type="button"
                  onClick={copyReferralLink}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  {copiedLink ? "Copied ✓" : "Copy Link"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLoginIdentifier(createdPartner.partner_code);
                  setCreatedPartner(null);
                  setMode("login");
                }}
                className="text-xs font-bold underline text-text-muted hover:text-foreground cursor-pointer"
              >
                Sign in to Partner Dashboard →
              </button>
            </div>
          ) : dashboard ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-panel-border pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-black">{dashboard.partner.name}</h2>
                    <span className="text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                      {dashboard.summary.tier === "growth" ? "Growth Partner" : "Standard Partner"}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted font-mono mt-1">
                    Code: {dashboard.partner.partner_code} • UPI: {dashboard.partner.upi_id || "Not set"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={copyReferralLink}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    {copiedLink ? "Copied Referral Link ✓" : "Copy Referral Link"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDashboard(null)}
                    className="px-3 py-2 rounded-xl border border-panel-border text-xs font-bold cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-background border border-panel-border">
                  <p className="text-[11px] text-text-muted font-bold uppercase">Active Paying</p>
                  <p className="text-2xl font-black mt-1">
                    {dashboard.summary.active_paying_referrals}
                    <span className="text-xs text-text-muted font-semibold"> / {dashboard.summary.growth_threshold}</span>
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-background border border-panel-border">
                  <p className="text-[11px] text-text-muted font-bold uppercase">Total Referrals</p>
                  <p className="text-2xl font-black mt-1">{dashboard.summary.total_referrals}</p>
                </div>
                <div className="p-4 rounded-2xl bg-background border border-panel-border">
                  <p className="text-[11px] text-text-muted font-bold uppercase">Pending Payout</p>
                  <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
                    ₹{dashboard.summary.pending_payout}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-background border border-panel-border">
                  <p className="text-[11px] text-text-muted font-bold uppercase">Total Paid</p>
                  <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                    ₹{dashboard.summary.total_paid}
                  </p>
                </div>
              </div>

              {/* Referrals & Monthly Statements */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <h3 className="text-sm font-black">Referred Libraries (24-Month Tracking)</h3>
                  <div className="border border-panel-border rounded-2xl divide-y divide-panel-border bg-background">
                    {dashboard.referrals.length === 0 ? (
                      <p className="p-4 text-xs text-text-muted">No referred libraries yet. Share your link to start earning.</p>
                    ) : (
                      dashboard.referrals.map((r) => (
                        <div key={r.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="font-bold">{r.library_name}</p>
                            <p className="text-[11px] text-text-muted font-mono">
                              {r.library_slug} • {r.commission_ends_at ? `Ends ${new Date(r.commission_ends_at).toLocaleDateString("en-IN")}` : "Awaiting first payment"}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-neutral-500/10 border border-panel-border">
                            {r.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-black">Monthly Commission Statements</h3>
                  <div className="border border-panel-border rounded-2xl divide-y divide-panel-border bg-background">
                    {dashboard.commissions.length === 0 ? (
                      <p className="p-4 text-xs text-text-muted">No commission statements yet.</p>
                    ) : (
                      dashboard.commissions.map((c) => (
                        <div key={c.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="font-bold font-mono">{c.billing_month} • ₹{c.plan_amount} plan ({c.tier_applied})</p>
                            <p className="text-[11px] text-text-muted">
                              Commission: <strong className="text-foreground">₹{c.commission_amount}</strong>
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-neutral-500/10 border border-panel-border">
                            {c.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </section>

        {/* Official Programme Terms Summary */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-2">
            <h3 className="font-black text-sm">3. Commission Duration</h3>
            <p className="text-text-muted leading-relaxed">
              Payable for up to 24 months per referred customer starting from that customer&apos;s first successful subscription payment. Each customer&apos;s 24-month period is tracked independently and stops if they cancel or stop paying.
            </p>
          </div>
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-2">
            <h3 className="font-black text-sm">4. Monthly Payments</h3>
            <p className="text-text-muted leading-relaxed">
              Calculated monthly on successfully collected subscription payments only. Refunds, reversals, failed payments, and fraudulent subscriptions do not qualify. Paid after monthly reconciliation, subject to applicable tax requirements.
            </p>
          </div>
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-2">
            <h3 className="font-black text-sm">5. Referral Attribution</h3>
            <p className="text-text-muted leading-relaxed">
              Referrals must be recorded before or during onboarding via your unique code or link. The first verifiable registration receives attribution. Existing customers and self-referrals are not eligible unless explicitly approved.
            </p>
          </div>
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-2 md:col-span-2 lg:col-span-1">
            <h3 className="font-black text-sm">6. Future Business Opportunities</h3>
            <p className="text-text-muted leading-relaxed">
              Active partners in good standing are eligible for future Karo Padhai projects and additional products with separate commission structures. Eligibility does not guarantee fixed income, employment, ownership, or equity.
            </p>
          </div>
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-2 md:col-span-2">
            <h3 className="font-black text-sm">7. Programme Integrity</h3>
            <p className="text-text-muted leading-relaxed">
              Karo Padhai may investigate suspicious referrals, duplicate accounts, payment manipulation, or fraudulent activity and exclude invalid referrals. Programme terms may be updated with reasonable notice; already-earned commissions are handled under the applicable agreement.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
