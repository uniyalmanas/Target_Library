import { Library, LibrarySettings } from "./types";
import { LibraryAccessInfo } from "./tenant";

export interface LibrarySettingsResponse {
  library: Library;
  settings: LibrarySettings;
  access: LibraryAccessInfo;
}

const CLIENT_SETTINGS_TTL_MS = 30 * 1000; // 30s in-memory cache
const memoryCache = new Map<string, { data: LibrarySettingsResponse; expires: number }>();
const inFlightRequests = new Map<string, Promise<LibrarySettingsResponse | null>>();

export function invalidateClientTenantCache(slug?: string) {
  if (slug) {
    memoryCache.delete(slug);
    inFlightRequests.delete(slug);
  } else {
    memoryCache.clear();
    inFlightRequests.clear();
  }
}

// Automatically clear client cache when settings are updated anywhere in the app
if (typeof window !== "undefined") {
  window.addEventListener("library-settings-updated", () => {
    invalidateClientTenantCache();
  });
}

/**
 * Deduplicated, cached fetcher for /api/libraries/[slug]/settings.
 * Prevents multiple mounted components (HeaderNavbar, TenantFooter, Views)
 * from firing duplicate simultaneous network requests for the same library.
 */
export async function fetchLibrarySettingsCached(
  slug: string,
  force = false
): Promise<LibrarySettingsResponse | null> {
  if (!slug) return null;

  const now = Date.now();
  if (!force) {
    const cached = memoryCache.get(slug);
    if (cached && now < cached.expires) {
      return cached.data;
    }

    const existingPromise = inFlightRequests.get(slug);
    if (existingPromise) {
      return existingPromise;
    }
  }

  const url = force
    ? `/api/libraries/${encodeURIComponent(slug)}/settings?_t=${now}`
    : `/api/libraries/${encodeURIComponent(slug)}/settings`;

  const promise = fetch(url, force ? { cache: "no-store" } : undefined)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as LibrarySettingsResponse;
      memoryCache.set(slug, {
        data,
        expires: Date.now() + CLIENT_SETTINGS_TTL_MS,
      });
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inFlightRequests.delete(slug);
    });

  inFlightRequests.set(slug, promise);
  return promise;
}
