import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

function isHiddenSlug(slug: string): boolean {
  const s = slug.toLowerCase();
  return (
    s === "demo-library" ||
    s === "platform-config" ||
    s.startsWith("sys-") ||
    s.startsWith("testing-") ||
    s.includes("test-library")
  );
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticRoutes = [
    { route: "", priority: 1.0, changeFrequency: "weekly" as const },
    { route: "/library-management-app", priority: 0.95, changeFrequency: "weekly" as const },
    { route: "/features", priority: 0.9, changeFrequency: "weekly" as const },
    { route: "/signup", priority: 0.9, changeFrequency: "monthly" as const },
    { route: "/login", priority: 0.7, changeFrequency: "monthly" as const },
    { route: "/contact", priority: 0.6, changeFrequency: "monthly" as const },
    { route: "/terms", priority: 0.4, changeFrequency: "yearly" as const },
    { route: "/privacy", priority: 0.4, changeFrequency: "yearly" as const },
    { route: "/refund", priority: 0.4, changeFrequency: "yearly" as const },
  ];

  const entries: MetadataRoute.Sitemap = staticRoutes.map((item) => ({
    url: `${SITE_URL}${item.route}`,
    lastModified: now,
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }));

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(
        `${supabaseUrl}/rest/v1/libraries?select=slug,subdomain,updated_at,subscription_status&limit=200`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
          signal: controller.signal,
          next: { revalidate: 3600 },
        }
      );
      clearTimeout(timer);

      if (res.ok) {
        const rows = (await res.json()) as Array<{
          slug?: string;
          subdomain?: string | null;
          updated_at?: string | null;
          subscription_status?: string | null;
        }>;
        for (const row of rows) {
          if (!row.slug || isHiddenSlug(row.slug)) continue;
          if (row.subscription_status === "suspended") continue;
          const loc = row.subdomain
            ? `https://${encodeURIComponent(row.subdomain)}.karopadhai.com`
            : `${SITE_URL}/l/${encodeURIComponent(row.slug)}/site`;
          entries.push({
            url: loc,
            lastModified: row.updated_at ? new Date(row.updated_at) : now,
            changeFrequency: "weekly",
            priority: 0.8,
          });
        }
      }
    } catch {
      // Fall back cleanly to static platform entries
    }
  }

  return entries;
}
