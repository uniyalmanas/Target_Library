import { supabase } from "@/lib/supabase";
import {
  calculateCommissionAmount,
  computeCommissionEndDate,
  getCurrentBillingMonthIST,
  getPartnerTier,
  isSelfReferral,
  isWithinCommissionWindow,
  normalizePlanAmount,
} from "@/lib/partnerProgram";

export async function attributeLibraryReferral(params: {
  referralCode?: string | null;
  libraryId: string;
  librarySlug: string;
  libraryName: string;
  ownerPhone?: string | null;
  ownerEmail?: string | null;
}): Promise<{ attributed: boolean; partnerCode?: string; reason?: string }> {
  const code = (params.referralCode || "").trim().toUpperCase();
  if (!code) return { attributed: false };

  try {
    const { data: partner, error: partnerErr } = await supabase
      .from("partners")
      .select("id, partner_code, phone, email, status")
      .eq("partner_code", code)
      .maybeSingle();

    if (partnerErr || !partner) {
      return { attributed: false, reason: "Partner code not found" };
    }
    if (partner.status !== "active") {
      return { attributed: false, reason: "Partner is not active" };
    }

    if (
      isSelfReferral({
        partnerPhone: partner.phone,
        partnerEmail: partner.email,
        ownerPhone: params.ownerPhone,
        ownerEmail: params.ownerEmail,
      })
    ) {
      return { attributed: false, reason: "Self-referrals are not eligible" };
    }

    // First verifiable referral registration receives attribution (library_id is UNIQUE)
    const { error: insertErr } = await supabase
      .from("partner_referrals")
      .insert({
        partner_id: partner.id,
        library_id: params.libraryId,
        library_slug: params.librarySlug,
        library_name: params.libraryName,
        status: "attributed",
      });

    if (insertErr) {
      return { attributed: false, reason: "Already attributed" };
    }

    await supabase
      .from("libraries")
      .update({ referred_by_code: partner.partner_code })
      .eq("id", params.libraryId);

    return { attributed: true, partnerCode: partner.partner_code };
  } catch {
    return { attributed: false };
  }
}

export async function recordPartnerCommissionForPayment(params: {
  libraryId: string;
  planAmount: number;
  sourceRequestId?: string | null;
}): Promise<{ recorded: boolean; commissionAmount?: number; tier?: string }> {
  try {
    const { data: referral, error: refErr } = await supabase
      .from("partner_referrals")
      .select("*")
      .eq("library_id", params.libraryId)
      .maybeSingle();

    if (refErr || !referral) {
      return { recorded: false };
    }

    if (referral.status === "flagged" || referral.status === "cancelled") {
      return { recorded: false };
    }

    const { data: partner } = await supabase
      .from("partners")
      .select("id, status")
      .eq("id", referral.partner_id)
      .maybeSingle();

    if (!partner || partner.status !== "active") {
      return { recorded: false };
    }

    const now = new Date();
    const firstPaidAt = referral.first_paid_at || now.toISOString();
    const commissionEndsAt = referral.commission_ends_at || computeCommissionEndDate(firstPaidAt);

    if (!isWithinCommissionWindow(firstPaidAt, commissionEndsAt, now)) {
      return { recorded: false };
    }

    // Mark referral active & lock in 24-month window if first payment
    await supabase
      .from("partner_referrals")
      .update({
        first_paid_at: firstPaidAt,
        commission_ends_at: commissionEndsAt,
        status: "active",
        updated_at: now.toISOString(),
      })
      .eq("id", referral.id);

    // Count active, verified, paying referrals for this partner (including this one)
    const { count: activeCount } = await supabase
      .from("partner_referrals")
      .select("id", { count: "exact", head: true })
      .eq("partner_id", partner.id)
      .eq("status", "active");

    const tier = getPartnerTier(activeCount || 1);
    const normalizedPlan = normalizePlanAmount(params.planAmount);
    if (!normalizedPlan) return { recorded: false };

    const commissionAmount = calculateCommissionAmount(normalizedPlan, tier);
    const billingMonth = getCurrentBillingMonthIST(now);

    const { error: commErr } = await supabase
      .from("partner_commissions")
      .upsert(
        {
          partner_id: partner.id,
          referral_id: referral.id,
          library_id: params.libraryId,
          billing_month: billingMonth,
          plan_amount: normalizedPlan,
          tier_applied: tier,
          commission_amount: commissionAmount,
          status: "pending",
          source_request_id: params.sourceRequestId || null,
          updated_at: now.toISOString(),
        },
        { onConflict: "referral_id,billing_month" }
      );

    if (commErr) {
      return { recorded: false };
    }

    // Growth Partner rate applies to ALL qualifying active referrals for the current billing month
    if (tier === "growth") {
      await supabase
        .from("partner_commissions")
        .update({
          tier_applied: "growth",
          commission_amount: 100,
          updated_at: now.toISOString(),
        })
        .eq("partner_id", partner.id)
        .eq("billing_month", billingMonth)
        .eq("plan_amount", 299)
        .eq("status", "pending");

      await supabase
        .from("partner_commissions")
        .update({
          tier_applied: "growth",
          commission_amount: 200,
          updated_at: now.toISOString(),
        })
        .eq("partner_id", partner.id)
        .eq("billing_month", billingMonth)
        .eq("plan_amount", 599)
        .eq("status", "pending");
    }

    return { recorded: true, commissionAmount, tier };
  } catch {
    return { recorded: false };
  }
}
