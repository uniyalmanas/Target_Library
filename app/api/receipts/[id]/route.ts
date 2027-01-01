import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { requireStaff, getSession } from "@/lib/serverAuth";
import { getLibraryBySlug } from "@/lib/tenant";
import { sortShiftsChronologically } from "@/lib/shifts";
import { checkSharedRateLimit, recordSharedFailedAttempt, getClientIp } from "@/lib/rateLimit";
import { isValidReceiptPassToken } from "@/lib/receiptAccess";
import { getStudentSession } from "@/lib/studentAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");
    const passToken = searchParams.get("t");
    const receiptNo = Number(id);
    if (!id || Number.isNaN(receiptNo)) {
      return NextResponse.json({ error: "Invalid receipt number" }, { status: 400 });
    }

    let filterLibraryId: string | null = null;
    if (slug) {
      try {
        const lib = await getLibraryBySlug(slug);
        filterLibraryId = lib.id;
      } catch {
        return NextResponse.json({ error: "Library not found" }, { status: 404 });
      }
    } else {
      const session = getSession(req);
      if (session?.libraryId) {
        filterLibraryId = session.libraryId;
      }
    }

    let receiptQuery = supabase
      .from("receipts")
      .select(`
        receipt_no,
        subscription_type,
        shift_type,
        has_sheet,
        amount_paid,
        payment_mode,
        start_date,
        end_date,
        created_at,
        student_id,
        library_id,
        members (student_id, name, phone, aadhar_no),
        seats (seat_number)
      `)
      .eq("receipt_no", receiptNo);

    if (filterLibraryId) {
      receiptQuery = receiptQuery.eq("library_id", filterLibraryId);
    }

    let { data: receipt, error } = await receiptQuery.single();

    if (
      error &&
      (error.code === "42703" ||
        error.message?.includes("aadhar_no") ||
        error.message?.includes("payment_mode") ||
        error.message?.includes("library_id"))
    ) {
      let retryQuery = supabase
        .from("receipts")
        .select(`
          receipt_no,
          subscription_type,
          shift_type,
          has_sheet,
          amount_paid,
          start_date,
          end_date,
          created_at,
          student_id,
          members (student_id, name, phone),
          seats (seat_number)
        `)
        .eq("receipt_no", receiptNo);
      if (filterLibraryId) {
        retryQuery = retryQuery.eq("library_id", filterLibraryId);
      }
      const retry = await retryQuery.single();
      receipt = retry.data as typeof receipt;
      error = retry.error;
    }

    if (error || !receipt) {
      return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    }

    let library: {
      name: string;
      city: string;
      slug: string;
      logo_url?: string | null;
      upi_id?: string | null;
      upi_name?: string | null;
    } | null = null;
    let shiftsConfig = null;
    let sectionsConfig = null;
    let websiteConfig = null;

    const libId = (receipt as { library_id?: string | null }).library_id;
    if (libId) {
      const { data: libData } = await supabase
        .from("libraries")
        .select("name, city, slug, logo_url, upi_id, upi_name")
        .eq("id", libId)
        .maybeSingle();
      if (libData) {
        library = libData;
      }

      const { data: settsData } = await supabase
        .from("library_settings")
        .select("shifts_config, sections_config, website_config")
        .eq("library_id", libId)
        .maybeSingle();
      if (settsData?.shifts_config && Array.isArray(settsData.shifts_config)) {
        shiftsConfig = sortShiftsChronologically(settsData.shifts_config);
      }
      if (settsData?.sections_config && Array.isArray(settsData.sections_config)) {
        sectionsConfig = settsData.sections_config;
      }
      if (settsData?.website_config && typeof settsData.website_config === "object") {
        websiteConfig = settsData.website_config;
      }
    }

    // A caller may read the full receipt only if they are signed-in staff/owner
    // of this tenant, or they hold a signed pass link issued for this receipt.
    // Legacy links without a token get a deliberately limited, non-sensitive view.
    const auth = requireStaff(req, library?.slug || undefined);
    const hasPassToken =
      !!library?.slug && isValidReceiptPassToken(passToken, receiptNo, library.slug);
    const studentSession = library?.slug ? getStudentSession(req, library.slug) : null;
    const isOwnerStudent =
      Boolean(studentSession) &&
      studentSession?.libraryId === libId &&
      Number(studentSession?.studentId) === Number((receipt as { student_id?: number | null }).student_id);

    if (slug && library?.slug && slug.toLowerCase() !== library.slug.toLowerCase()) {
      return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    }

    const limited = !auth.authorized && !hasPassToken && !isOwnerStudent;
    if (!auth.authorized) {
      const ip = getClientIp(req);
      const rateKey = `receipt_view:${ip}`;
      const rateOpts = { windowMs: 10 * 60 * 1000, maxAttempts: 30, lockoutDurationMs: 15 * 60 * 1000 };
      const rateCheck = await checkSharedRateLimit(rateKey, rateOpts);
      if (!rateCheck.allowed) {
        return NextResponse.json(
          { error: "Too many receipt requests. Please try again later." },
          { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSeconds || 60) } }
        );
      }
      await recordSharedFailedAttempt(rateKey, rateOpts);
    }

    // Without a tenant context, a signed link, or a session, refuse entirely —
    // this blocks blind enumeration of sequential receipt numbers.
    if (limited && !slug) {
      return NextResponse.json(
        { error: "A secure pass link or staff sign-in is required." },
        { status: 403 }
      );
    }

    const memberObj = (
      receipt as {
        members?: { name?: string | null; aadhar_no?: string | null; phone?: string | null } | null;
      }
    ).members;
    if (!auth.authorized && memberObj) {
      if ("aadhar_no" in memberObj) {
        memberObj.aadhar_no = null;
      }
      if (memberObj.phone) {
        const digits = String(memberObj.phone).replace(/\D/g, "");
        memberObj.phone = digits.length >= 4 ? `••••••${digits.slice(-4)}` : "••••";
      }
    }

    if (limited) {
      // Legacy/self-generated pass links still show a useful pass, but never
      // disclose the library's UPI payment identity to an unauthenticated caller.
      const safeLibrary = library
        ? { name: library.name, city: library.city, slug: library.slug, logo_url: library.logo_url }
        : null;
      return NextResponse.json({
        receipt,
        library: safeLibrary,
        shiftsConfig,
        sectionsConfig,
        websiteConfig,
        limited: true,
        message: "Ask your library for a secure pass link to view payment details.",
      });
    }

    return NextResponse.json({
      receipt,
      library,
      shiftsConfig,
      sectionsConfig,
      websiteConfig,
      limited: false,
    });
  } catch (err: unknown) {
    console.error("[receipt-detail] failed to load receipt", err);
    return NextResponse.json({ error: "Failed to load receipt" }, { status: 500 });
  }
}
