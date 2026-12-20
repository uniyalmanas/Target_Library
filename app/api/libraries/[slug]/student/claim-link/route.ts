import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { requireStaff } from "@/lib/serverAuth";
import { getLibraryBySlug, resolveLibraryId } from "@/lib/tenant";
import { buildClaimFingerprint, createStudentClaimToken } from "@/lib/studentAuth";
import { isMissingSchemaError } from "@/lib/reviews";
import { normalizePhone10 } from "@/lib/phone";
import { SITE_URL } from "@/lib/site";
import { logAuditEvent } from "@/lib/auditLog";

export const dynamic = "force-dynamic";

/**
 * POST /api/libraries/[slug]/student/claim-link
 * Staff / Owner endpoint to generate a signed, single-use WhatsApp activation link
 * for a specific student (proves possession of the student's registered phone at ₹0 cost).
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

    const body = (await req.json()) as { student_id?: number | string };
    const studentId = Number(body.student_id);
    if (!Number.isFinite(studentId) || studentId <= 0) {
      return NextResponse.json({ error: "Valid student_id is required." }, { status: 400 });
    }

    const libraryId = await resolveLibraryId(slug, auth.session);
    const library = await getLibraryBySlug(slug);

    const { data: member, error } = await supabase
      .from("members")
      .select("student_id, name, phone, email, student_pin_updated_at")
      .eq("library_id", libraryId)
      .eq("student_id", studentId)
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

    if (!member) {
      return NextResponse.json({ error: "Student not found in this library." }, { status: 404 });
    }

    const fp = buildClaimFingerprint(member.student_pin_updated_at, member.email);
    const token = createStudentClaimToken({
      libraryId,
      slug: library.slug,
      studentId: member.student_id,
      fp,
    });

    const portalBase =
      library.subdomain && library.subdomain.trim()
        ? `https://${encodeURIComponent(library.subdomain.trim())}.karopadhai.com/student`
        : `${SITE_URL}/l/${encodeURIComponent(library.slug)}/student`;
    const claimUrl = `${portalBase}?claim=${encodeURIComponent(token)}`;

    const phone10 = normalizePhone10(member.phone || "");
    const message = [
      `Hi ${member.name}!`,
      ``,
      `Activate your ${library.name} Student Account (ID #${member.student_id}) to view your seat, payment history, receipts & leave a verified review:`,
      claimUrl,
      ``,
      `You'll set your personal 4–6 digit PIN (and can link your Gmail for 1-tap login). This private link expires in 7 days and stops working after activation. Do not share it with anyone.`,
    ].join("\n");

    const whatsappUrl =
      phone10 && phone10.length === 10
        ? `https://wa.me/91${phone10}?text=${encodeURIComponent(message)}`
        : null;

    await logAuditEvent(supabase, {
      libraryId,
      actorRole: auth.session?.role || "staff",
      action: "STUDENT_CLAIM_LINK_CREATED",
      entityType: "member",
      entityId: studentId,
      summary: `Generated WhatsApp activation link for student #${studentId} (${member.name})`,
    });

    return NextResponse.json({
      success: true,
      studentId: member.student_id,
      studentName: member.name,
      phone: phone10 || null,
      claimUrl,
      whatsappUrl,
      hasEmail: Boolean(member.email),
      hasPin: Boolean(member.student_pin_updated_at),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate activation link." },
      { status: 500 }
    );
  }
}
