import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { supabase } from "@/lib/supabase";
import { requireStaff } from "@/lib/serverAuth";
import { resolveLibraryId } from "@/lib/tenant";
import { isValidStudentPin } from "@/lib/studentAuth";
import { isMissingSchemaError } from "@/lib/reviews";
import { logAuditEvent } from "@/lib/auditLog";

export const dynamic = "force-dynamic";

/**
 * POST /api/libraries/[slug]/student/set-pin
 * Desk Staff / Owner endpoint to issue or reset a student's 4-6 digit portal PIN.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const auth = requireStaff(req, slug);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Staff authorization required." },
        { status: auth.status || 401 }
      );
    }

    const body = (await req.json()) as {
      student_id?: number | string;
      pin?: string;
      unlink_email?: boolean;
    };
    const studentId = Number(body.student_id);
    if (!Number.isFinite(studentId) || studentId <= 0) {
      return NextResponse.json({ error: "Valid student_id is required." }, { status: 400 });
    }

    const libraryId = await resolveLibraryId(slug, auth.session);
    const updates: Record<string, unknown> = {};

    if (body.pin !== undefined) {
      if (!isValidStudentPin(body.pin)) {
        return NextResponse.json(
          { error: "PIN must be 4 to 6 numeric digits." },
          { status: 400 }
        );
      }
      updates.student_pin_hash = await bcrypt.hash(body.pin.trim(), 10);
      updates.student_pin_updated_at = new Date().toISOString();
    }

    if (body.unlink_email === true) {
      updates.email = null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "Provide a PIN or unlink_email flag." }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("members")
      .update(updates)
      .eq("library_id", libraryId)
      .eq("student_id", studentId)
      .select("student_id, name")
      .maybeSingle();

    if (error) {
      if (isMissingSchemaError(error)) {
        return NextResponse.json(
          { error: "Run ADD_STUDENT_ACCOUNTS_AND_REVIEWS.sql in Supabase first." },
          { status: 503 }
        );
      }
      throw error;
    }
    if (!data) {
      return NextResponse.json({ error: "Student not found in this library." }, { status: 404 });
    }

    await logAuditEvent(supabase, {
      libraryId,
      actorRole: auth.session?.role || "staff",
      action: body.unlink_email ? "STUDENT_EMAIL_UNLINKED" : "STUDENT_PIN_RESET",
      entityType: "member",
      entityId: studentId,
      summary: body.unlink_email
        ? `Unlinked Google email for student #${studentId} (${data.name})`
        : `Reset Student Portal PIN for student #${studentId} (${data.name})`,
    });

    return NextResponse.json({ success: true, student_id: studentId });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update student credentials." },
      { status: 500 }
    );
  }
}
