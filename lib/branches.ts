import { supabase } from "./supabase";

export interface BranchSummary {
  id: string;
  slug: string;
  subdomain: string | null;
  name: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  logo_url: string | null;
  parent_library_id: string | null;
  branch_label: string | null;
  total_seats: number;
  shifts_config: Array<{
    id?: string;
    name: string;
    start_time?: string;
    end_time?: string;
    price: number;
  }>;
}

/**
 * Resolves all branches in the same brand group as `slug`
 * (linked via parent_library_id, or fallback to matching owner_email).
 */
export async function getBrandBranchesBySlug(slug: string): Promise<{
  current: BranchSummary | null;
  rootId: string | null;
  branches: BranchSummary[];
}> {
  const cleanSlug = slug.trim().toLowerCase();

  // Select base fields first; try with parent_library_id/branch_label and fall back gracefully
  let currentRow: Record<string, any> | null = null;
  const fullRes = await supabase
    .from("libraries")
    .select(
      "id, slug, subdomain, name, city, address, phone, logo_url, parent_library_id, branch_label, owner_email, library_settings(total_seats, shifts_config)"
    )
    .eq("slug", cleanSlug)
    .maybeSingle();

  if (fullRes.error && fullRes.error.code === "42703") {
    const basicRes = await supabase
      .from("libraries")
      .select(
        "id, slug, subdomain, name, city, address, phone, logo_url, library_settings(total_seats, shifts_config)"
      )
      .eq("slug", cleanSlug)
      .maybeSingle();
    currentRow = basicRes.data as Record<string, any> | null;
  } else {
    currentRow = fullRes.data as Record<string, any> | null;
  }

  if (!currentRow) {
    return { current: null, rootId: null, branches: [] };
  }

  const rootId: string = currentRow.parent_library_id || currentRow.id;
  const mapRow = (row: Record<string, any>): BranchSummary => {
    const settingsObj = Array.isArray(row.library_settings)
      ? row.library_settings[0]
      : row.library_settings;
    return {
      id: row.id,
      slug: row.slug,
      subdomain: row.subdomain ?? null,
      name: row.name,
      city: row.city ?? null,
      address: row.address ?? null,
      phone: row.phone ?? null,
      logo_url: row.logo_url ?? null,
      parent_library_id: row.parent_library_id ?? null,
      branch_label: row.branch_label ?? null,
      total_seats: Number(settingsObj?.total_seats) || 60,
      shifts_config: Array.isArray(settingsObj?.shifts_config)
        ? settingsObj.shifts_config
        : [],
    };
  };

  const current = mapRow(currentRow);

  // Query all branches in this parent_library_id group
  const groupRes = await supabase
    .from("libraries")
    .select(
      "id, slug, subdomain, name, city, address, phone, logo_url, parent_library_id, branch_label, library_settings(total_seats, shifts_config)"
    )
    .or(`id.eq.${rootId},parent_library_id.eq.${rootId}`)
    .order("created_at", { ascending: true });

  if (groupRes.error || !groupRes.data) {
    return { current, rootId, branches: [current] };
  }

  const branches = groupRes.data.map((r) => mapRow(r as Record<string, any>));
  // Ensure root/main branch appears first
  branches.sort((a, b) => {
    if (a.id === rootId && b.id !== rootId) return -1;
    if (b.id === rootId && a.id !== rootId) return 1;
    return 0;
  });

  return { current, rootId, branches };
}
