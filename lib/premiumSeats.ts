import { PremiumSeatTier, SectionConfig, WebsiteConfig } from "./types";

/**
 * Parses numeric seat ranges/lists from a human-entered string like:
 * "1-20", "Seats 1–20, 25", "Hall B (1-15)"
 */
function matchesNumberRanges(text: string, targetNum: number): boolean {
  const rangeRegex = /(\d+)\s*[-–—to]+\s*(\d+)|(\d+)/gi;
  let hasAnyNumber = false;
  let match: RegExpExecArray | null;

  while ((match = rangeRegex.exec(text)) !== null) {
    hasAnyNumber = true;
    if (match[1] && match[2]) {
      const start = Number(match[1]);
      const end = Number(match[2]);
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      if (targetNum >= lo && targetNum <= hi) return true;
    } else if (match[3]) {
      if (Number(match[3]) === targetNum) return true;
    }
  }

  return hasAnyNumber ? false : false;
}

function hasAnyNumericSpec(text: string): boolean {
  return /\d/.test(text);
}

/**
 * Resolves whether a raw global seat number belongs to any configured
 * Premium / VIP seat tier in `website_config.premium_seats`.
 * Works for both Normal libraries and 1-N per-hall (`restart_numbering`) libraries.
 */
export function resolvePremiumSeatForNumber(
  rawSeatNumber: number | string | null | undefined,
  websiteConfig?: WebsiteConfig | null,
  sectionsConfig?: SectionConfig[] | null
): PremiumSeatTier | null {
  if (!websiteConfig?.show_premium_seats || !Array.isArray(websiteConfig.premium_seats)) {
    return null;
  }

  const rawNum = Number(rawSeatNumber);
  if (!Number.isFinite(rawNum) || rawNum <= 0 || rawNum === 9999) {
    return null;
  }

  const sections = Array.isArray(sectionsConfig) ? sectionsConfig : [];
  const matchedHall = sections.find((s) => rawNum >= s.from_seat && rawNum <= s.to_seat) || null;
  const localNum =
    matchedHall?.restart_numbering ? rawNum - matchedHall.from_seat + 1 : rawNum;

  // Pass 1: Hall-specific tiers (e.g. "Hall B (1-10)" or "VIP Hall") take priority
  for (const tier of websiteConfig.premium_seats) {
    if (!tier || !tier.name?.trim() || !(Number(tier.price) > 0)) continue;
    const spec = (tier.seat_range || "").trim();
    if (!spec) continue;

    const specLower = spec.toLowerCase();
    const namedHall = sections.find((s) => {
      const hName = (s.name || "").trim().toLowerCase();
      return hName.length > 0 && specLower.includes(hName);
    });

    if (!namedHall) continue;
    if (rawNum < namedHall.from_seat || rawNum > namedHall.to_seat) {
      continue;
    }

    const withoutHall = specLower.replace(namedHall.name.trim().toLowerCase(), " ");
    if (!hasAnyNumericSpec(withoutHall)) {
      return tier; // Entire hall is premium
    }
    const hallLocalNum = namedHall.restart_numbering
      ? rawNum - namedHall.from_seat + 1
      : rawNum;
    if (matchesNumberRanges(withoutHall, hallLocalNum) || matchesNumberRanges(withoutHall, rawNum)) {
      return tier;
    }
  }

  // Pass 2: Generic numeric tiers without a hall name (e.g. "Seats 1-20")
  for (const tier of websiteConfig.premium_seats) {
    if (!tier || !tier.name?.trim() || !(Number(tier.price) > 0)) continue;
    const spec = (tier.seat_range || "").trim();
    if (!spec) continue;

    const specLower = spec.toLowerCase();
    const hasHallName = sections.some((s) => {
      const hName = (s.name || "").trim().toLowerCase();
      return hName.length > 0 && specLower.includes(hName);
    });
    if (hasHallName) continue;

    if (matchesNumberRanges(spec, rawNum)) {
      return tier;
    }
    if (
      sections.length <= 1 &&
      matchedHall?.restart_numbering &&
      localNum !== rawNum &&
      matchesNumberRanges(spec, localNum)
    ) {
      return tier;
    }
  }

  return null;
}
