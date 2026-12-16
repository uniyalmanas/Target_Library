export const SITE_NAME = "LibraryOS";

const envUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://library-ms-three.vercel.app").trim();
export const SITE_URL = envUrl.replace(/\/+$/, "");

export const SUPPORT_EMAIL = (process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@libraryos.in").trim();
export const SUPPORT_WHATSAPP = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "").replace(/\D/g, "");
export const SUPPORT_WHATSAPP_DISPLAY = SUPPORT_WHATSAPP
  ? `+${SUPPORT_WHATSAPP}`
  : "";

export function whatsappLink(message: string) {
  if (!SUPPORT_WHATSAPP) return null;
  return `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}`;
}

export const SITE_DESCRIPTION =
  "LibraryOS is the operating system for Indian study libraries — seat management, admissions, fee collection, and student passes in one workspace.";
