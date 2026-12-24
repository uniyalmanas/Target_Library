/**
 * Single source of truth for the public SaaS plan prices.
 * Keep marketing copy, signup, provisioning and billing UI aligned here.
 */
export const STARTER_MONTHLY_FEE = 299;
export const STANDARD_MONTHLY_FEE = 599;
export const GROWTH_MONTHLY_FEE = STANDARD_MONTHLY_FEE;
export const BRANCH_MONTHLY_FEE = 299;
export const STARTER_SEAT_LIMIT = 100;

export function monthlyFeeForSeats(seats: number): number {
  return seats <= STARTER_SEAT_LIMIT ? STARTER_MONTHLY_FEE : STANDARD_MONTHLY_FEE;
}

export function planLabelForFee(fee: number | null | undefined): string {
  return fee === STARTER_MONTHLY_FEE ? "Starter" : "Standard";
}
