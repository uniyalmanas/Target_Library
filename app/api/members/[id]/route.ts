import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { requireStaff } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Retrieve member first to resolve tenant for strict RBAC check
  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("*")
    .eq("student_id", id)
    .single();

  if (memberError || !member) {
    return NextResponse.json({ error: memberError?.message || "Member not found" }, { status: 404 });
  }

  let library = null;
  let settings = null;
  let librarySlug: string | undefined;

  if (member?.library_id) {
    const { data: lib } = await supabase
      .from("libraries")
      .select("id, name, slug, city")
      .eq("id", member.library_id)
      .maybeSingle();
    library = lib;
    librarySlug = lib?.slug;

    const { data: sett } = await supabase
      .from("library_settings")
      .select("shifts_config")
      .eq("library_id", member.library_id)
      .maybeSingle();
    settings = sett;
  }

  const auth = requireStaff(req, librarySlug);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Authentication required" }, { status: auth.status || 401 });
  }

  const { data: receipts, error: receiptsError } = await supabase
    .from("receipts")
    .select("*, seats(seat_number)")
    .eq("student_id", id)
    .order("start_date", { ascending: false });

  if (receiptsError) {
    return NextResponse.json({ error: receiptsError.message }, { status: 500 });
  }

  return NextResponse.json({ member, receipts, library, settings });
}
