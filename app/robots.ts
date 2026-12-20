import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/",
        "/libraries",
        "/libraries/",
        "/library-management-app",
        "/features",
        "/l/*/site",
        "/signup",
        "/contact",
        "/terms",
        "/privacy",
        "/refund",
      ],
      disallow: [
        "/api/",
        "/auth/",
        "/superadmin",
        "/export-cache",
        "/import",
        "/receipts/",
        "/members",
        "/collections",
        "/due-fees",
        "/expenses",
        "/new-receipt",
        "/dashboard",
        "/desk",
        "/l/*/collections",
        "/l/*/dashboard",
        "/l/*/due-fees",
        "/l/*/expenses",
        "/l/*/join",
        "/l/*/logs",
        "/l/*/members",
        "/l/*/new-receipt",
        "/l/*/print",
        "/l/*/settings",
        "/l/*/student",
        "/l/*/website",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
