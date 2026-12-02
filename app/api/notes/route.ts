import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug, DEFAULT_LIBRARY_ID, isDemoSlug } from "@/lib/tenant";
import { requireStaff } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

const ALLOWED_COLORS = new Set(["amber", "sky", "rose", "emerald"]);

function formatNotesDbError(error: { code?: string; message?: string }) {
  const msg = error.message || "Database error";
  const isMissingTable =
    error.code === "PGRST205" ||
    (msg.includes("library_notes") && (msg.includes("schema cache") || msg.includes("does not exist")));

  if (isMissingTable) {
    return NextResponse.json(
      {
        error: "Sticky notes table is not set up yet. Run supabase/CREATE_LIBRARY_NOTES.sql in your Supabase SQL Editor.",
        code: "NOTES_TABLE_MISSING",
      },
      { status: 503 }
    );
  }
  return NextResponse.json({ error: msg }, { status: 500 });
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");

    if (isDemoSlug(slug)) {
      return NextResponse.json({
        notes: [
          {
            id: "demo-note-1",
            student_id: 35,
            student_name: "Demo Student",
            seat_number: "12",
            note_text: "ID-35 has ₹200 pending from last month's sheet add-on.",
            color: "amber",
            is_resolved: false,
            created_by: "Morning Shift Staff",
            created_at: new Date().toISOString(),
          },
        ],
      });
    }

    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Staff authorization required." },
        { status: auth.status || 401 }
      );
    }

    let libraryId = DEFAULT_LIBRARY_ID;
    if (slug) {
      const lib = await getLibraryBySlug(slug);
      libraryId = lib.id;
    }

    const { data, error } = await supabase
      .from("library_notes")
      .select("*")
      .eq("library_id", libraryId)
      .order("is_resolved", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      return formatNotesDbError(error);
    }

    return NextResponse.json({ notes: data || [] });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load sticky notes" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";

    if (isDemoSlug(slug)) {
      return NextResponse.json({ error: "Demo mode is read-only." }, { status: 403 });
    }

    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Staff authorization required." },
        { status: auth.status || 401 }
      );
    }

    const noteText = typeof body.note_text === "string" ? body.note_text.trim() : "";
    if (!noteText) {
      return NextResponse.json({ error: "Note text cannot be empty." }, { status: 400 });
    }

    let libraryId = DEFAULT_LIBRARY_ID;
    if (slug) {
      const lib = await getLibraryBySlug(slug);
      libraryId = lib.id;
    }

    const parsedStudentId =
      body.student_id !== undefined && body.student_id !== null && String(body.student_id).trim() !== ""
        ? Number(body.student_id)
        : null;

    const color =
      typeof body.color === "string" && ALLOWED_COLORS.has(body.color)
        ? body.color
        : "amber";

    const createdBy =
      auth.session?.fullName || auth.session?.username || auth.session?.role || "Librarian";

    const { data, error } = await supabase
      .from("library_notes")
      .insert({
        library_id: libraryId,
        student_id: parsedStudentId && !Number.isNaN(parsedStudentId) ? parsedStudentId : null,
        student_name:
          typeof body.student_name === "string" && body.student_name.trim()
            ? body.student_name.trim()
            : null,
        seat_number:
          typeof body.seat_number === "string" && body.seat_number.trim()
            ? body.seat_number.trim()
            : null,
        note_text: noteText,
        color,
        is_resolved: false,
        created_by: createdBy,
      })
      .select()
      .single();

    if (error) {
      return formatNotesDbError(error);
    }

    return NextResponse.json({ note: data }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save sticky note" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const id = typeof body.id === "string" ? body.id.trim() : "";

    if (!id) {
      return NextResponse.json({ error: "Note ID is required." }, { status: 400 });
    }

    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Staff authorization required." },
        { status: auth.status || 401 }
      );
    }

    let libraryId = DEFAULT_LIBRARY_ID;
    if (slug) {
      const lib = await getLibraryBySlug(slug);
      libraryId = lib.id;
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.is_resolved === "boolean") {
      updates.is_resolved = body.is_resolved;
    }
    if (typeof body.note_text === "string" && body.note_text.trim()) {
      updates.note_text = body.note_text.trim();
    }
    if (typeof body.color === "string" && ALLOWED_COLORS.has(body.color)) {
      updates.color = body.color;
    }

    const { data, error } = await supabase
      .from("library_notes")
      .update(updates)
      .eq("id", id)
      .eq("library_id", libraryId)
      .select()
      .single();

    if (error) {
      return formatNotesDbError(error);
    }

    return NextResponse.json({ note: data });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update sticky note" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Note ID is required." }, { status: 400 });
    }

    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Staff authorization required." },
        { status: auth.status || 401 }
      );
    }

    let libraryId = DEFAULT_LIBRARY_ID;
    if (slug) {
      const lib = await getLibraryBySlug(slug);
      libraryId = lib.id;
    }

    const { error } = await supabase
      .from("library_notes")
      .delete()
      .eq("id", id)
      .eq("library_id", libraryId);

    if (error) {
      return formatNotesDbError(error);
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete sticky note" },
      { status: 500 }
    );
  }
}
