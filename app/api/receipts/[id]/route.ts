import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { requireStaff, getSession } from "@/lib/serverAuth";
import { getLibraryBySlug } from "@/lib/tenant";
import { sortShiftsChronologically } from "@/lib/shifts";
import { checkSharedRateLimit, recordSharedFailedAttempt, getClientIp } from "@/lib/rateLimit";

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
        .select("shifts_config")
        .eq("library_id", libId)
        .maybeSingle();
      if (settsData?.shifts_config && Array.isArray(settsData.shifts_config)) {
        shiftsConfig = sortShiftsChronologically(settsData.shifts_config);
      }
    }

    // Only expose sensitive PII (aadhar_no, full phone) to authenticated staff/owner of this library
    const auth = requireStaff(req, library?.slug);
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

    const memberObj = (receipt as { members?: { aadhar_no?: string | null; phone?: string | null } | null }).members;
    if (!auth.authorized && memberObj) {
      if ("aadhar_no" in memberObj) {
        memberObj.aadhar_no = null;
      }
      if (memberObj.phone) {
        const digits = String(memberObj.phone).replace(/\D/g, "");
        memberObj.phone = digits.length >= 4 ? `••••••${digits.slice(-4)}` : "••••";
      }
    }

    return NextResponse.json({
      receipt,
      library,
      shiftsConfig,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load receipt" },
      { status: 500 }
    );
  }
}
