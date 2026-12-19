/**
 * Platform (SaaS) payment/support identity.
 *
 * These values are safe to import from client components because they only use
 * NEXT_PUBLIC_* variables. The literal defaults are retained for backwards
 * compatibility with the live site; configure the env vars before taking the
 * product to market so no personal identity is baked into the client bundle.
 */
export const PLATFORM_UPI_ID = (
  process.env.NEXT_PUBLIC_SAAS_UPI_ID || "uniyalmanas@oksbi"
).trim();

export const PLATFORM_UPI_NAME = (
  process.env.NEXT_PUBLIC_SAAS_UPI_NAME || "Manas Uniyal"
).trim();

export const PLATFORM_SUPPORT_PHONE = (
  process.env.NEXT_PUBLIC_SAAS_SUPPORT_PHONE || "8535035757"
).replace(/\D/g, "");

/** Server-only: founder email kept as a compatibility fallback. */
export const LEGACY_SUPERADMIN_EMAIL = "uniyalmanas@gmail.com";
