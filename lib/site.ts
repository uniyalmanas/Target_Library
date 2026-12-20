export const SITE_NAME = "KaroPadhai";

const envUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.karopadhai.com").trim();
export const SITE_URL = envUrl.replace(/\/+$/, "");

export const SUPPORT_EMAIL = (process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@karopadhai.com").trim();
export const SUPPORT_WHATSAPP = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "").replace(/\D/g, "");
export const SUPPORT_WHATSAPP_DISPLAY = SUPPORT_WHATSAPP
  ? `+${SUPPORT_WHATSAPP}`
  : "";

export function whatsappLink(message: string) {
  if (!SUPPORT_WHATSAPP) return null;
  return `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}`;
}

export const SITE_DESCRIPTION =
  "KaroPadhai (Karo Padhai) is the Indian study library management app for self-study halls and reading rooms — live seat matrix, 0% Soundbox UPI fees, receipts, staff roles, and WhatsApp reminders.";
