import { SITE_URL } from "./site";

export interface DirectoryShift {
  id?: string;
  name: string;
  start_time?: string;
  end_time?: string;
  base_price?: number;
  sheet_price?: number;
}

export interface DirectoryLibrarySettings {
  total_seats?: number | null;
  shifts_config?: DirectoryShift[] | null;
}

export interface DirectoryLibraryRecord {
  id: string;
  slug: string;
  subdomain?: string | null;
  name: string;
  city: string | null;
  address?: string | null;
  logo_url?: string | null;
  subscription_status?: "trial" | "active" | "expired" | "suspended" | null;
  updated_at?: string | null;
  library_settings?: DirectoryLibrarySettings | DirectoryLibrarySettings[] | null;
}

export interface CityBucket {
  slug: string;
  name: string;
  libraries: DirectoryLibraryRecord[];
}

export function isHiddenDirectorySlug(slug: string): boolean {
  const s = slug.toLowerCase();
  return (
    s === "demo-library" ||
    s === "platform-config" ||
    s.startsWith("sys-") ||
    s.startsWith("testing-") ||
    s.includes("test-library")
  );
}

export function getDirectorySettings(
  lib: DirectoryLibraryRecord
): DirectoryLibrarySettings | null {
  if (!lib.library_settings) return null;
  return Array.isArray(lib.library_settings)
    ? lib.library_settings[0] || null
    : lib.library_settings;
}

export function cityToSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Normalizes raw city inputs like "Nehru Colony,Dehradun" -> { slug: "dehradun", name: "Dehradun" }
 * so neighborhood prefixes group cleanly under their parent city page.
 */
export function normalizeCity(raw?: string | null): { slug: string; name: string } | null {
  if (!raw || !raw.trim()) return null;
  const parts = raw
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const candidate = (parts.length > 0 ? parts[parts.length - 1] : raw.trim())
    .replace(/\s+/g, " ")
    .trim();
  const slug = cityToSlug(candidate);
  if (!slug || slug.length < 2) return null;
  const name = candidate
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
  return { slug, name };
}

export function getLibraryPublicUrl(lib: {
  slug: string;
  subdomain?: string | null;
}): string {
  if (lib.subdomain && lib.subdomain.trim()) {
    return `https://${encodeURIComponent(lib.subdomain.trim())}.karopadhai.com`;
  }
  return `${SITE_URL}/l/${encodeURIComponent(lib.slug)}/site`;
}

export function getLibraryMinPrice(lib: DirectoryLibraryRecord): number | null {
  const sett = getDirectorySettings(lib);
  const shifts = Array.isArray(sett?.shifts_config) ? sett.shifts_config : [];
  const prices = shifts
    .map((s) => Number(s.base_price || 0))
    .filter((p) => Number.isFinite(p) && p > 0);
  return prices.length > 0 ? Math.min(...prices) : null;
}

export async function fetchPublicLibraries(): Promise<DirectoryLibraryRecord[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return [];
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `${supabaseUrl}/rest/v1/libraries?select=id,slug,subdomain,name,city,address,logo_url,subscription_status,updated_at,library_settings(total_seats,shifts_config)&slug=neq.platform-config&limit=300`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        signal: controller.signal,
        next: { revalidate: 300 },
      }
    );
    clearTimeout(timer);

    if (!res.ok) {
      // Retry without unsupported filter syntax just in case PostgREST rejects neq=
      const fallbackRes = await fetch(
        `${supabaseUrl}/rest/v1/libraries?select=id,slug,subdomain,name,city,address,logo_url,subscription_status,updated_at,library_settings(total_seats,shifts_config)&limit=300`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
          next: { revalidate: 300 },
        }
      );
      if (!fallbackRes.ok) return [];
      const rows = (await fallbackRes.json()) as DirectoryLibraryRecord[];
      return filterAndSortLibraries(rows);
    }

    const rows = (await res.json()) as DirectoryLibraryRecord[];
    return filterAndSortLibraries(rows);
  } catch {
    return [];
  }
}

function filterAndSortLibraries(rows: DirectoryLibraryRecord[]): DirectoryLibraryRecord[] {
  return rows
    .filter((lib) => {
      if (!lib?.slug || isHiddenDirectorySlug(lib.slug)) return false;
      if (lib.subscription_status === "suspended") return false;
      return true;
    })
    .sort((a, b) => {
      const aActive = a.subscription_status === "active" ? 1 : 0;
      const bActive = b.subscription_status === "active" ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      const aSeats = getDirectorySettings(a)?.total_seats || 0;
      const bSeats = getDirectorySettings(b)?.total_seats || 0;
      return bSeats - aSeats;
    });
}

export function groupLibrariesByCity(libraries: DirectoryLibraryRecord[]): CityBucket[] {
  const map = new Map<string, CityBucket>();
  for (const lib of libraries) {
    const city = normalizeCity(lib.city);
    if (!city) continue;
    const existing = map.get(city.slug);
    if (existing) {
      existing.libraries.push(lib);
    } else {
      map.set(city.slug, {
        slug: city.slug,
        name: city.name,
        libraries: [lib],
      });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.libraries.length - a.libraries.length || a.name.localeCompare(b.name)
  );
}
