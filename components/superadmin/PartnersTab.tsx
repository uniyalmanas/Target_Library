"use client";

import { useEffect, useState, useCallback } from "react";

interface PartnerRow {
  id: string;
  partner_code: string;
  name: string;
  phone: string;
  email: string | null;
  upi_id: string | null;
  city: string | null;
  status: string;
  created_at: string;
}

interface ReferralRow {
  id: string;
  partner_id: string;
  library_slug: string;
  library_name: string;
  first_paid_at: string | null;
  commission_ends_at: string | null;
  status: string;
  flag_reason: string | null;
  library_payment?: {
    subscription_status: string | null;
    monthly_fee: number | null;
    trial_ends_at: string | null;
    subscription_ends_at: string | null;
  } | null;
}

interface CommissionRow {
  id: string;
  partner_id: string;
  billing_month: string;
  plan_amount: number;
  tier_applied: string;
  commission_amount: number;
  status: string;
}

export default function PartnersTab() {
  const [partners, setPartners] = useState<PartnerRow[]>([]);
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/partners", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setPartners(data.partners || []);
        setReferrals(data.referrals || []);
        setCommissions(data.commissions || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/partners", { cache: "no-store" });
        if (res.ok && active) {
          const data = await res.json();
          setPartners(data.partners || []);
          setReferrals(data.referrals || []);
          setCommissions(data.commissions || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleAction = async (payload: Record<string, unknown>, id: string) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/partners", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return <div className="p-6 text-xs text-text-muted">Loading Partner Programme data...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Partners Directory */}
      <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black">Registered Partners ({partners.length})</h3>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1 rounded-lg border border-panel-border text-xs font-bold cursor-pointer"
          >
            Refresh
          </button>
        </div>
        {partners.length === 0 ? (
          <p className="text-xs text-text-muted">No partners registered yet (or run ADD_PARTNER_PROGRAM.sql in Supabase).</p>
        ) : (
          <div className="divide-y divide-panel-border">
            {partners.map((p) => {
              const activeRefs = referrals.filter((r) => r.partner_id === p.id && r.status === "active").length;
              return (
                <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold">
                      {p.name} <span className="font-mono text-rose-500">({p.partner_code})</span>
                    </p>
                    <p className="text-[11px] text-text-muted font-mono">
                      {p.phone} • UPI: {p.upi_id || "—"} • Active Referrals: {activeRefs} ({activeRefs >= 25 ? "Growth" : "Standard"})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border border-panel-border">
                      {p.status}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() =>
                        handleAction(
                          {
                            action: "update_partner_status",
                            partner_id: p.id,
                            status: p.status === "active" ? "suspended" : "active",
                          },
                          p.id
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border border-panel-border text-[11px] font-bold cursor-pointer"
                    >
                      {p.status === "active" ? "Suspend" : "Activate"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Referred Libraries & 24-Month Tracking */}
      <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-black">Referred Libraries &amp; 24-Month Tracking ({referrals.length})</h3>
        {referrals.length === 0 ? (
          <p className="text-xs text-text-muted">No referred libraries recorded yet.</p>
        ) : (
          <div className="divide-y divide-panel-border">
            {referrals.map((r) => {
              const partner = partners.find((p) => p.id === r.partner_id);
              return (
                <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold">
                      {r.library_name}{" "}
                      <span className="font-mono text-text-muted">({r.library_slug})</span>
                      {r.library_payment?.subscription_status === "active" ? (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          Paid • ₹{r.library_payment.monthly_fee || 0}/mo
                        </span>
                      ) : r.library_payment?.subscription_status === "trial" ? (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Free Trial (Not Paid Yet)
                        </span>
                      ) : r.library_payment?.subscription_status ? (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                          {r.library_payment.subscription_status}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-text-muted font-mono">
                      Partner: {partner?.name || "—"} ({partner?.partner_code || "—"}) •{" "}
                      {r.first_paid_at
                        ? `First Paid: ${new Date(r.first_paid_at).toLocaleDateString("en-IN")} → Ends: ${
                            r.commission_ends_at
                              ? new Date(r.commission_ends_at).toLocaleDateString("en-IN")
                              : "—"
                          }`
                        : "Awaiting first payment"}
                    </p>
                    {r.flag_reason && (
                      <p className="text-[11px] text-rose-500 mt-0.5">Reason: {r.flag_reason}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border border-panel-border">
                      {r.status}
                    </span>
                    {r.status !== "flagged" && (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => {
                          const reason = window.prompt("Optional reason for flagging this referral:") || "Flagged by SuperAdmin";
                          handleAction(
                            {
                              action: "update_referral_status",
                              referral_id: r.id,
                              status: "flagged",
                              flag_reason: reason,
                            },
                            r.id
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold cursor-pointer"
                      >
                        Flag
                      </button>
                    )}
                    {r.status !== "cancelled" && (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() =>
                          handleAction(
                            {
                              action: "update_referral_status",
                              referral_id: r.id,
                              status: "cancelled",
                            },
                            r.id
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-rose-500/30 text-rose-500 text-[11px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                    {(r.status === "flagged" || r.status === "cancelled") && (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() =>
                          handleAction(
                            {
                              action: "update_referral_status",
                              referral_id: r.id,
                              status: r.first_paid_at ? "active" : "attributed",
                              flag_reason: null,
                            },
                            r.id
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Monthly Commissions */}
      <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-black">Monthly Commission Statements ({commissions.length})</h3>
        {commissions.length === 0 ? (
          <p className="text-xs text-text-muted">No commissions generated yet.</p>
        ) : (
          <div className="divide-y divide-panel-border">
            {commissions.map((c) => {
              const partner = partners.find((p) => p.id === c.partner_id);
              return (
                <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold font-mono">
                      {c.billing_month} • {partner?.name || c.partner_id} ({partner?.partner_code || "—"})
                    </p>
                    <p className="text-[11px] text-text-muted">
                      Plan ₹{c.plan_amount} • Tier: {c.tier_applied} • Payout: <strong>₹{c.commission_amount}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border border-panel-border">
                      {c.status}
                    </span>
                    {c.status !== "paid" && c.status !== "reversed" && (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() =>
                          handleAction(
                            { action: "update_commission_status", commission_id: c.id, status: "paid" },
                            c.id
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Mark Paid
                      </button>
                    )}
                    {c.status !== "reversed" && (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() =>
                          handleAction(
                            { action: "update_commission_status", commission_id: c.id, status: "reversed" },
                            c.id
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-rose-500/30 text-rose-500 text-[11px] font-bold cursor-pointer"
                      >
                        Reverse
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
