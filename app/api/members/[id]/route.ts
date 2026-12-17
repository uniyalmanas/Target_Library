import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { requireStaff, requireOwner } from "@/lib/serverAuth";
import { logAuditEvent } from "@/lib/auditLog";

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

  let receiptsQuery = supabase
    .from("receipts")
    .select("*, seats(seat_number)")
    .eq("student_id", id);
  if (member.library_id) {
    receiptsQuery = receiptsQuery.eq("library_id", member.library_id);
  }
  const { data: receipts, error: receiptsError } = await receiptsQuery
    .order("start_date", { ascending: false });

  if (receiptsError) {
    return NextResponse.json({ error: receiptsError.message }, { status: 500 });
  }

  return NextResponse.json({ member, receipts, library, settings });
}

/**
 * PATCH /api/members/[id]
 * Owner-only endpoint to change a student's Member ID to match the physical register.
 * Guarantees no two members can share the same student_id.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const oldId = Number(id);
    if (!Number.isInteger(oldId) || oldId <= 0) {
      return NextResponse.json({ error: "Invalid current student ID." }, { status: 400 });
    }

    const body = await req.json();
    const newId = Number(body?.new_student_id);
    if (!Number.isInteger(newId) || newId <= 0) {
      return NextResponse.json({ error: "New Student ID must be a positive whole number." }, { status: 400 });
    }

    const { data: oldMember, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("student_id", oldId)
      .single();

    if (memberError || !oldMember) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    let librarySlug: string | undefined;
    if (oldMember.library_id) {
      const { data: lib } = await supabase
        .from("libraries")
        .select("slug")
        .eq("id", oldMember.library_id)
        .maybeSingle();
      librarySlug = lib?.slug;
    }

    const auth = requireOwner(req, librarySlug);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Only the Library Owner can edit Student IDs." },
        { status: auth.status || 403 }
      );
    }

    if (newId === oldId) {
      return NextResponse.json({ success: true, old_student_id: oldId, new_student_id: newId });
    }

    // Ensure no two members ever share the same student_id
    const { data: conflict } = await supabase
      .from("members")
      .select("student_id, name")
      .eq("student_id", newId)
      .maybeSingle();

    if (conflict) {
      return NextResponse.json(
        {
          error: `Student ID #${newId} is already assigned to ${conflict.name}. No two IDs can match.`,
        },
        { status: 409 }
      );
    }

    const savedPhone = oldMember.phone;

    // 1. Insert new member row with temp phone=null so unique phone index doesn't collide
    const { error: insErr } = await supabase
      .from("members")
      .insert({ ...oldMember, student_id: newId, phone: null });
    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    // 2. Re-link all receipts in this library to new student_id
    let recUpd = supabase
      .from("receipts")
      .update({ student_id: newId })
      .eq("student_id", oldId);
    if (oldMember.library_id) {
      recUpd = recUpd.eq("library_id", oldMember.library_id);
    }
    const { error: recErr } = await recUpd;
    if (recErr) {
      // Rollback new row
      await supabase.from("members").delete().eq("student_id", newId);
      return NextResponse.json({ error: recErr.message }, { status: 500 });
    }

    // 3. Re-link any library notes in this library
    try {
      let noteUpd = supabase
        .from("library_notes")
        .update({ student_id: newId })
        .eq("student_id", oldId);
      if (oldMember.library_id) {
        noteUpd = noteUpd.eq("library_id", oldMember.library_id);
      }
      await noteUpd;
    } catch {
      // Ignore if table not present
    }

    // 4. Delete old member row
    const { error: delErr } = await supabase
      .from("members")
      .delete()
      .eq("student_id", oldId);
    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    // 5. Restore phone on the new member row
    if (savedPhone) {
      const { error: phErr } = await supabase
        .from("members")
        .update({ phone: savedPhone })
        .eq("student_id", newId);
      if (phErr) {
        return NextResponse.json({ error: phErr.message }, { status: 500 });
      }
    }

    if (oldMember.library_id) {
      await logAuditEvent(supabase, {
        libraryId: oldMember.library_id,
        actorRole: auth.session?.role || "owner",
        action: "MEMBER_ID_CHANGED",
        entityType: "member",
        entityId: newId,
        summary: `Changed Student ID for ${oldMember.name}: #${oldId} → #${newId}`,
        beforeData: { student_id: oldId, name: oldMember.name, phone: savedPhone },
        afterData: { student_id: newId, name: oldMember.name, phone: savedPhone },
      });
    }

    return NextResponse.json({
      success: true,
      old_student_id: oldId,
      new_student_id: newId,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update Student ID." },
      { status: 500 }
    );
  }
}
