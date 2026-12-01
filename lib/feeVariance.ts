export interface FeeVarianceInfo {
  hasVariance: boolean;
  diff: number; // amount_paid - expected_amount (< 0: less/short, > 0: more/extra)
  absDiff: number;
  type: "exact" | "less" | "more";
  label: string;
}

/**
 * Computes whether a student paid less or more than the expected/standard fee.
 */
export function computeFeeVariance(
  amountPaid: number | string | null | undefined,
  expectedAmount: number | string | null | undefined
): FeeVarianceInfo {
  const paid = Number(amountPaid) || 0;
  const expected =
    expectedAmount !== null && expectedAmount !== undefined && expectedAmount !== ""
      ? Number(expectedAmount)
      : paid;

  if (!expected || expected <= 0 || Math.round(paid) === Math.round(expected)) {
    return {
      hasVariance: false,
      diff: 0,
      absDiff: 0,
      type: "exact",
      label: "Exact Fee",
    };
  }

  const diff = Math.round(paid - expected);
  const absDiff = Math.abs(diff);

  if (diff < 0) {
    return {
      hasVariance: true,
      diff,
      absDiff,
      type: "less",
      label: `₹${absDiff} Less / Pending`,
    };
  }

  return {
    hasVariance: true,
    diff,
    absDiff,
    type: "more",
    label: `+₹${absDiff} Extra / Advance`,
  };
}
