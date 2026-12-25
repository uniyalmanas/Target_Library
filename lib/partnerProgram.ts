import { STARTER_MONTHLY_FEE, STANDARD_MONTHLY_FEE } from "@/lib/pricing";

export const GROWTH_PARTNER_THRESHOLD = 25;
export const COMMISSION_DURATION_MONTHS = 24;

export type PartnerTier = "standard" | "growth";

export const COMMISSION_RATES: Record<PartnerTier, { starter299: number; standard599: number }> = {
  standard: {
    starter299: 75,
    standard599: 150,
  },
  growth: {
    starter299: 100,
    standard599: 200,
  },
};

export function getPartnerTier(activePayingReferrals: number): PartnerTier {
  return activePayingReferrals >= GROWTH_PARTNER_THRESHOLD ? "growth" : "standard";
}

export function normalizePlanAmount(amount: number | null | undefined): 299 | 599 | null {
  const num = Number(amount || 0);
  if (num <= 0) return null;
  if (num <= STARTER_MONTHLY_FEE) return 299;
  return STANDARD_MONTHLY_FEE >= 599 ? 599 : 599;
}

export function calculateCommissionAmount(
  planAmount: number | null | undefined,
  tier: PartnerTier
): number {
  const normalized = normalizePlanAmount(planAmount);
  if (!normalized) return 0;
  const rates = COMMISSION_RATES[tier];
  return normalized === 299 ? rates.starter299 : rates.standard599;
}

export function computeCommissionEndDate(firstPaidAt: string | Date): string {
  const d = new Date(firstPaidAt);
  d.setUTCMonth(d.getUTCMonth() + COMMISSION_DURATION_MONTHS);
  return d.toISOString();
}

export function isWithinCommissionWindow(
  firstPaidAt: string | Date | null | undefined,
  commissionEndsAt: string | Date | null | undefined,
  at: Date = new Date()
): boolean {
  if (!firstPaidAt) return true; // First payment starts the 24-month clock
  const end = commissionEndsAt
    ? new Date(commissionEndsAt)
    : new Date(computeCommissionEndDate(firstPaidAt));
  return at.getTime() < end.getTime();
}

export function getCurrentBillingMonthIST(at: Date = new Date()): string {
  const ist = new Date(at.getTime() + 5.5 * 60 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function generatePartnerCode(name: string): string {
  const clean = (name || "PARTNER")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 5) || "KP";
  const rand = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4).padEnd(4, "X");
  return `KP-${clean}${rand}`;
}

export function isSelfReferral(params: {
  partnerPhone?: string | null;
  partnerEmail?: string | null;
  ownerPhone?: string | null;
  ownerEmail?: string | null;
}): boolean {
  const pPhone = (params.partnerPhone || "").replace(/\D/g, "").slice(-10);
  const oPhone = (params.ownerPhone || "").replace(/\D/g, "").slice(-10);
  if (pPhone.length === 10 && oPhone.length === 10 && pPhone === oPhone) {
    return true;
  }
  const pEmail = (params.partnerEmail || "").trim().toLowerCase();
  const oEmail = (params.ownerEmail || "").trim().toLowerCase();
  if (pEmail && oEmail && pEmail === oEmail) {
    return true;
  }
  return false;
}
