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
  "KaroPadhai (Karo Padhai) is India's study library management app — live seat matrix, 0% Soundbox UPI fees, receipts, staff roles & WhatsApp reminders.";

export const HOME_SOCIAL_LINKS = {
  instagram: (process.env.NEXT_PUBLIC_INSTAGRAM_URL || "https://www.instagram.com/karopadhai").trim(),
  youtube: (process.env.NEXT_PUBLIC_YOUTUBE_URL || "https://www.youtube.com/@karopadhai").trim(),
  facebook: (process.env.NEXT_PUBLIC_FACEBOOK_URL || "https://www.facebook.com/karopadhai").trim(),
  x: (process.env.NEXT_PUBLIC_X_URL || "https://x.com/karopadhai").trim(),
  linkedin: (process.env.NEXT_PUBLIC_LINKEDIN_URL || "https://www.linkedin.com/company/karopadhai").trim(),
  telegram: (process.env.NEXT_PUBLIC_TELEGRAM_URL || "").trim(),
};
