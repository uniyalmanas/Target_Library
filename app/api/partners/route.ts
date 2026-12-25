import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { supabase } from "@/lib/supabase";
import { requireSuperAdmin } from "@/lib/serverAuth";
import { checkSharedRateLimit, getClientIp } from "@/lib/rateLimit";
import { normalizePhone10 } from "@/lib/phone";
import {
  COMMISSION_DURATION_MONTHS,
  GROWTH_PARTNER_THRESHOLD,
  generatePartnerCode,
  getCurrentBillingMonthIST,
  getPartnerTier,
} from "@/lib/partnerProgram";

export const dynamic = "force-dynamic";

/**
 * GET /api/partners
 * - SuperAdmin: lists all partners, referrals, and commissions
 * - Partner portal: ?code=...&passcode=... OR ?phone=...&passcode=...
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const code = (searchParams.get("code") || "").trim().toUpperCase();
    const phoneParam = normalizePhone10(searchParams.get("phone"));
    const passcode = (searchParams.get("passcode") || "").trim();

    if (!code && !phoneParam) {
      const auth = requireSuperAdmin(req);
      if (!auth.authorized) {
        return NextResponse.json(
          { error: auth.error || "SuperAdmin authorization required." },
          { status: auth.status || 401 }
        );
      }

      const [partnersRes, referralsRes, commissionsRes] = await Promise.all([
        supabase
          .from("partners")
          .select("id, partner_code, name, phone, email, upi_id, city, status, notes, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("partner_referrals")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("partner_commissions")
          .select("*")
          .order("billing_month", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);

      const rawReferrals = referralsRes.data || [];
      const libraryIds = Array.from(new Set(rawReferrals.map((r) => r.library_id).filter(Boolean)));
      let libraryStatusMap: Record<
        string,
        {
          subscription_status: string | null;
          monthly_fee: number | null;
          trial_ends_at: string | null;
          subscription_ends_at: string | null;
        }
      > = {};

      if (libraryIds.length > 0) {
        const { data: libsData } = await supabase
          .from("libraries")
          .select("id, subscription_status, monthly_fee, trial_ends_at, subscription_ends_at")
          .in("id", libraryIds);
        if (libsData) {
          libraryStatusMap = Object.fromEntries(
            libsData.map((l) => [
              l.id,
              {
                subscription_status: l.subscription_status ?? null,
                monthly_fee: l.monthly_fee ?? null,
                trial_ends_at: l.trial_ends_at ?? null,
                subscription_ends_at: l.subscription_ends_at ?? null,
              },
            ])
          );
        }
      }

      const enrichedReferrals = rawReferrals.map((r) => ({
        ...r,
        library_payment: libraryStatusMap[r.library_id] || null,
      }));

      return NextResponse.json({
        partners: partnersRes.data || [],
        referrals: enrichedReferrals,
        commissions: commissionsRes.data || [],
        current_month: getCurrentBillingMonthIST(),
      });
    }

    // Partner self-lookup with rate limit + passcode check
    const ip = getClientIp(req);
    const rl = await checkSharedRateLimit(`partner_login:${ip}`, {
      maxAttempts: 12,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }

    if (!passcode || passcode.length < 4) {
      return NextResponse.json(
        { error: "Partner code/phone and passcode are required." },
        { status: 400 }
      );
    }

    let query = supabase
      .from("partners")
      .select("id, partner_code, name, phone, email, upi_id, city, status, passcode_hash, created_at");

    if (code) {
      query = query.eq("partner_code", code);
    } else if (phoneParam) {
      query = query.eq("phone", phoneParam);
    }

    const { data: partner, error } = await query.maybeSingle();
    if (error || !partner) {
      return NextResponse.json({ error: "Invalid partner credentials." }, { status: 401 });
    }

    const validPass = await bcrypt.compare(passcode, partner.passcode_hash);
    if (!validPass) {
      return NextResponse.json({ error: "Invalid partner credentials." }, { status: 401 });
    }

    const [referralsRes, commissionsRes] = await Promise.all([
      supabase
        .from("partner_referrals")
        .select("*")
        .eq("partner_id", partner.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("partner_commissions")
        .select("*")
        .eq("partner_id", partner.id)
        .order("billing_month", { ascending: false }),
    ]);

    const referrals = referralsRes.data || [];
    const commissions = commissionsRes.data || [];
    const activePayingCount = referrals.filter((r) => r.status === "active").length;
    const tier = getPartnerTier(activePayingCount);

    return NextResponse.json({
      partner: {
        id: partner.id,
        partner_code: partner.partner_code,
        name: partner.name,
        phone: partner.phone,
        email: partner.email,
        upi_id: partner.upi_id,
        city: partner.city,
        status: partner.status,
        created_at: partner.created_at,
      },
      summary: {
        tier,
        active_paying_referrals: activePayingCount,
        growth_threshold: GROWTH_PARTNER_THRESHOLD,
        commission_duration_months: COMMISSION_DURATION_MONTHS,
        total_referrals: referrals.length,
        total_earned: commissions
          .filter((c) => c.status !== "reversed")
          .reduce((sum, c) => sum + Number(c.commission_amount || 0), 0),
        total_paid: commissions
          .filter((c) => c.status === "paid")
          .reduce((sum, c) => sum + Number(c.commission_amount || 0), 0),
        pending_payout: commissions
          .filter((c) => c.status === "pending" || c.status === "approved")
          .reduce((sum, c) => sum + Number(c.commission_amount || 0), 0),
      },
      referrals,
      commissions,
    });
  } catch (err) {
    console.error("GET /api/partners error:", err);
    return NextResponse.json({ error: "Failed to load partner data" }, { status: 500 });
  }
}

/**
 * POST /api/partners
 * Public partner registration
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = await checkSharedRateLimit(`partner_signup:${ip}`, {
      maxAttempts: 8,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many registrations from this IP. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const phone = normalizePhone10(body.phone);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : null;
    const upiId = typeof body.upi_id === "string" ? body.upi_id.trim() : null;
    const city = typeof body.city === "string" ? body.city.trim() : null;
    const passcode = typeof body.passcode === "string" ? body.passcode.trim() : "";

    if (name.length < 2) {
      return NextResponse.json({ error: "Full name is required." }, { status: 400 });
    }
    if (!phone || phone.length !== 10) {
      return NextResponse.json({ error: "Valid 10-digit mobile number is required." }, { status: 400 });
    }
    if (passcode.length < 4) {
      return NextResponse.json({ error: "Please set a passcode (minimum 4 characters)." }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("partners")
      .select("id, partner_code")
      .eq("phone", phone)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: `A partner account already exists for ${phone} (Code: ${existing.partner_code}). Use Partner Login to access your dashboard.` },
        { status: 409 }
      );
    }

    const passcodeHash = await bcrypt.hash(passcode, 10);
    let partnerCode = generatePartnerCode(name);
    for (let i = 0; i < 3; i++) {
      const { data: codeTaken } = await supabase
        .from("partners")
        .select("id")
        .eq("partner_code", partnerCode)
        .maybeSingle();
      if (!codeTaken) break;
      partnerCode = generatePartnerCode(name);
    }

    const { data: created, error } = await supabase
      .from("partners")
      .insert({
        partner_code: partnerCode,
        name,
        phone,
        email: email || null,
        upi_id: upiId || null,
        city: city || null,
        passcode_hash: passcodeHash,
        status: "active",
      })
      .select("id, partner_code, name, phone, email, upi_id, city, status, created_at")
      .single();

    if (error || !created) {
      console.error("POST /api/partners error:", error);
      return NextResponse.json({ error: "Failed to register partner account." }, { status: 500 });
    }

    return NextResponse.json({ partner: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/partners error:", err);
    return NextResponse.json({ error: "Failed to register partner." }, { status: 500 });
  }
}

/**
 * PATCH /api/partners
 * SuperAdmin partner / referral / commission management
 */
export async function PATCH(req: Request) {
  try {
    const auth = requireSuperAdmin(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "SuperAdmin authorization required." },
        { status: auth.status || 401 }
      );
    }

    const body = await req.json();
    const { action } = body;

    if (action === "update_partner_status") {
      const { partner_id, status } = body;
      if (!partner_id || !["pending", "active", "suspended"].includes(status)) {
        return NextResponse.json({ error: "Invalid partner_id or status" }, { status: 400 });
      }
      const { error } = await supabase
        .from("partners")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", partner_id);
      if (error) {
        return NextResponse.json({ error: "Failed to update partner status" }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === "update_referral_status") {
      const { referral_id, status, flag_reason } = body;
      if (!referral_id || !["attributed", "active", "cancelled", "flagged"].includes(status)) {
        return NextResponse.json({ error: "Invalid referral_id or status" }, { status: 400 });
      }
      const { error } = await supabase
        .from("partner_referrals")
        .update({
          status,
          flag_reason: flag_reason || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", referral_id);
      if (error) {
        return NextResponse.json({ error: "Failed to update referral status" }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === "update_commission_status") {
      const { commission_id, status, notes } = body;
      if (!commission_id || !["pending", "approved", "paid", "reversed"].includes(status)) {
        return NextResponse.json({ error: "Invalid commission_id or status" }, { status: 400 });
      }
      const updates: Record<string, unknown> = {
        status,
        updated_at: new Date().toISOString(),
      };
      if (notes !== undefined) updates.notes = notes;
      if (status === "paid") updates.paid_at = new Date().toISOString();

      const { error } = await supabase
        .from("partner_commissions")
        .update(updates)
        .eq("id", commission_id);
      if (error) {
        return NextResponse.json({ error: "Failed to update commission status" }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/partners error:", err);
    return NextResponse.json({ error: "Failed to update partner record" }, { status: 500 });
  }
}
