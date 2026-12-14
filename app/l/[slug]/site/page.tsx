import PublicLibrarySite from "@/components/PublicLibrarySite";
import { getLibraryBySlug, getLibrarySettings, DEFAULT_SHIFTS } from "@/lib/tenant";
import { sortShiftsChronologically } from "@/lib/shifts";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function LibraryPublicWebsitePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const library = await getLibraryBySlug(slug);
  const settings = await getLibrarySettings(library.id);

  const shifts = sortShiftsChronologically(
    settings?.shifts_config && settings.shifts_config.length > 0
      ? settings.shifts_config
      : DEFAULT_SHIFTS
  );

  return (
    <PublicLibrarySite
      library={{
        name: library.name,
        slug: library.slug,
        city: library.city || "India",
        address: library.address ?? null,
        phone: library.phone ?? null,
        logo_url: library.logo_url ?? null,
      }}
      totalSeats={settings?.total_seats || 50}
      shifts={shifts}
      config={settings?.website_config || {}}
    />
  );
}
