import type { MetadataRoute } from "next";
import {
  fetchPublicLibraries,
  getLibraryPublicUrl,
  groupLibrariesByCity,
} from "@/lib/directory";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticRoutes = [
    { route: "", priority: 1.0, changeFrequency: "weekly" as const },
    { route: "/libraries", priority: 0.95, changeFrequency: "daily" as const },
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

  const libraries = await fetchPublicLibraries();
  const cities = groupLibrariesByCity(libraries);

  for (const city of cities) {
    entries.push({
      url: `${SITE_URL}/libraries/${encodeURIComponent(city.slug)}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    });
  }

  for (const lib of libraries) {
    entries.push({
      url: getLibraryPublicUrl(lib),
      lastModified: lib.updated_at ? new Date(lib.updated_at) : now,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  return entries;
}
