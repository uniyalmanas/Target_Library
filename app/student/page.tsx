import type { Metadata } from "next";
import CentralStudentPortal, { type StudentPortalLibraryItem } from "@/components/CentralStudentPortal";
import { fetchPublicLibraries, getLibraryPublicUrl, normalizeCity } from "@/lib/directory";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Student Portal — Sign In to Your Library Account",
  description:
    "Sign in to your KaroPadhai student account to view your seat number, shift timings, fee receipts, and share a verified library review.",
  robots: {
    index: false,
    follow: true,
  },
};

export default async function StudentPortalHubPage() {
  const libs = await fetchPublicLibraries();

  const items: StudentPortalLibraryItem[] = libs.map((lib) => {
    const cityInfo = normalizeCity(lib.city);
    const siteUrl = getLibraryPublicUrl(lib);
    const portalUrl =
      lib.subdomain && lib.subdomain.trim()
        ? `https://${encodeURIComponent(lib.subdomain.trim())}.karopadhai.com/student`
        : `/l/${encodeURIComponent(lib.slug)}/student`;
    return {
      id: lib.id,
      slug: lib.slug,
      name: lib.name,
      city: cityInfo?.name || lib.city || "India",
      subdomain: lib.subdomain ?? null,
      logo_url: lib.logo_url ?? null,
      portalUrl,
      siteUrl,
    };
  });

  return <CentralStudentPortal libraries={items} />;
}
