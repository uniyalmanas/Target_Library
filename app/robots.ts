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
        "/login",
        "/signup",
        "/contact",
        "/terms",
        "/privacy",
        "/refund",
      ],
      disallow: ["/api/", "/superadmin", "/export-cache", "/l/*/settings", "/l/*/print"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
