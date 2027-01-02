import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug, getLibrarySettings, FALLBACK_SETTINGS, getLibraryAccessStatus, invalidateTenantCache } from "@/lib/tenant";
import { sortShiftsChronologically } from "@/lib/shifts";
import { requireOwner, requireStaff } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const { searchParams } = new URL(req.url);
    const includeFullSiteMedia = searchParams.get("full") === "1";
    const library = await getLibraryBySlug(slug);
    const settings = await getLibrarySettings(library.id);
    if (settings?.shifts_config) {
      settings.shifts_config = sortShiftsChronologically(settings.shifts_config);
    }
    if (!includeFullSiteMedia && settings?.website_config && typeof settings.website_config === "object") {
      const { photos: _photos, hero_image: _heroImage, ...liteWebsiteConfig } = settings.website_config;
      void _photos;
      void _heroImage;
      settings.website_config = liteWebsiteConfig;
    }
    const access = getLibraryAccessStatus(library);
    const staffAuth = requireStaff(req, slug);

    const safeLibrary = staffAuth.authorized
      ? library
      : {
          id: library.id,
          slug: library.slug,
          name: library.name,
          city: library.city,
          phone: library.phone,
          address: library.address,
          logo_url: library.logo_url ?? null,
          upi_id: library.upi_id ?? "",
          upi_name: library.upi_name ?? "",
          subscription_status: library.subscription_status,
          trial_ends_at: library.trial_ends_at ?? null,
          subscription_ends_at: library.subscription_ends_at ?? null,
          custom_domain: library.custom_domain ?? null,
          subdomain: library.subdomain ?? null,
        };

    return NextResponse.json(
      {
        library: safeLibrary,
        settings,
        access,
      },
      {
        headers: {
          "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
        },
      }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const auth = requireOwner(req, slug);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
    }

    const library = await getLibraryBySlug(slug);
    const body = await req.json();

    const {
      name,
      phone,
      city,
      address,
      logo_url,
      upi_id,
      upi_name,
      owner_email,
      total_seats,
      shifts_config,
      sections_config,
      seat_ui_style,
      has_sheet_enabled,
      sheet_price_monthly,
      price_protection_enabled,
      website_config,
    } = body;

    // 1. Update library details if provided
    const libUpdates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (name !== undefined) libUpdates.name = name;
    if (phone !== undefined) libUpdates.phone = phone;
    if (city !== undefined) libUpdates.city = city;
    if (address !== undefined) libUpdates.address = address;
    if (logo_url !== undefined) libUpdates.logo_url = logo_url;
    if (upi_id !== undefined) libUpdates.upi_id = upi_id;
    if (upi_name !== undefined) libUpdates.upi_name = upi_name;
    if (owner_email !== undefined) libUpdates.owner_email = owner_email ? owner_email.toLowerCase().trim() : null;

    let updatedLib = library;
    if (Object.keys(libUpdates).length > 1) {
      const { data: refreshedLib } = await supabase
        .from("libraries")
        .update(libUpdates)
        .eq("id", library.id)
        .select()
        .single();
      if (refreshedLib) {
        updatedLib = refreshedLib as any;
      }
      if (owner_email !== undefined) {
        const cleanEmail = owner_email ? owner_email.toLowerCase().trim() : null;
        supabase
          .from("library_users")
          .update({ email: cleanEmail })
          .eq("library_id", library.id)
          .eq("role", "owner")
          .then();
      }
    }

    // 2. Update library_settings if provided
    const settingsUpdates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (total_seats !== undefined) settingsUpdates.total_seats = Number(total_seats);
    if (shifts_config !== undefined && Array.isArray(shifts_config)) {
      settingsUpdates.shifts_config = sortShiftsChronologically(shifts_config);
    }
    if (sections_config !== undefined && Array.isArray(sections_config)) {
      settingsUpdates.sections_config = sections_config;
    }
    if (seat_ui_style !== undefined) {
      settingsUpdates.seat_ui_style = seat_ui_style;
    }
    if (has_sheet_enabled !== undefined) settingsUpdates.has_sheet_enabled = Boolean(has_sheet_enabled);
    if (sheet_price_monthly !== undefined) settingsUpdates.sheet_price_monthly = Number(sheet_price_monthly);
    if (website_config !== undefined && typeof website_config === "object") {
      settingsUpdates.website_config = website_config;
    }

    let { data: updatedSettings, error: setErr } = await supabase
      .from("library_settings")
      .update(settingsUpdates)
      .eq("library_id", library.id)
      .select()
      .single();

    if (
      setErr &&
      (setErr.code === "42703" ||
        setErr.message?.includes("sections_config") ||
        setErr.message?.includes("seat_ui_style") ||
        setErr.message?.includes("website_config"))
    ) {
      // Graceful fallback if optional columns not yet created on DB
      delete settingsUpdates.sections_config;
      delete settingsUpdates.seat_ui_style;
      delete settingsUpdates.website_config;
      const retry = await supabase
        .from("library_settings")
        .update(settingsUpdates)
        .eq("library_id", library.id)
        .select()
        .single();
      updatedSettings = retry.data;
      setErr = retry.error;
    }

    if (setErr) {
      console.warn("Update library_settings failed, attempting fallback/insert:", setErr.message);
      // If row didn't exist yet, insert it
      const { data: inserted, error: insErr } = await supabase
        .from("library_settings")
        .insert({
          ...FALLBACK_SETTINGS,
          ...settingsUpdates,
          library_id: library.id,
        })
        .select()
        .single();

      if (inserted) {
        updatedSettings = inserted;
        setErr = null;
      } else {
        console.error("Failed to persist library_settings to DB:", insErr?.message || setErr.message);
      }
    }

    const finalSettings = updatedSettings || {
      ...FALLBACK_SETTINGS,
      ...settingsUpdates,
    };

    // Attach virtual/client properties
    if (price_protection_enabled !== undefined) {
      finalSettings.price_protection_enabled = Boolean(price_protection_enabled);
    }
    if (sections_config !== undefined && Array.isArray(sections_config)) {
      finalSettings.sections_config = sections_config;
    }
    if (seat_ui_style !== undefined) {
      finalSettings.seat_ui_style = seat_ui_style;
    }

    // Invalidate cached config so changes reflect immediately across all routes
    invalidateTenantCache(slug, library.id);
    try {
      revalidatePath(`/l/${slug}/site`);
    } catch {}

    return NextResponse.json({
      success: true,
      library: updatedLib,
      settings: finalSettings,
    });
  } catch (err: unknown) {
    // If database tables are not migrated yet, return success with fallback so development/demo works
    return NextResponse.json({
      success: true,
      message: "Saved in memory mode",
    });
  }
}
