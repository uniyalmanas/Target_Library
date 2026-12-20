import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug } from "@/lib/tenant";
import { normalizePhone10 } from "@/lib/phone";
import {
  checkSharedRateLimit,
  recordSharedFailedAttempt,
  resetSharedRateLimit,
  getClientIp,
} from "@/lib/rateLimit";
import {
  createStudentSessionToken,
  setStudentSessionCookie,
  clearStudentSessionCookie,
  getStudentSession,
  isValidStudentPin,
  buildClaimFingerprint,
  verifyStudentClaimToken,
} from "@/lib/studentAuth";
import { isMissingSchemaError } from "@/lib/reviews";

export const dynamic = "force-dynamic";

interface MemberAuthRow {
  student_id: number;
  name: string;
  phone: string | null;
  email?: string | null;
  student_pin_hash?: string | null;
  student_pin_updated_at?: string | null;
}

const PIN_RATE_OPTS = {
  windowMs: 15 * 60 * 1000,
  maxAttempts: 8,
  lockoutDurationMs: 15 * 60 * 1000,
};

function maskPhone(phone?: string | null): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  return `••••••${digits.slice(-4)}`;
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const library = await getLibraryBySlug(slug);
    const body = (await req.json()) as {
      action?: string;
      access_token?: string;
      claim_token?: string;
      phone?: string;
      pin?: string;
      student_id?: number;
    };

    const action = body.action || "";
    const ip = getClientIp(req);

    // ─── A. INSPECT SIGNED WHATSAPP CLAIM LINK (Single-Use Pre-Check) ───
    if (action === "inspect_claim") {
      const claim = verifyStudentClaimToken(body.claim_token);
      if (!claim || claim.libraryId !== library.id) {
        return NextResponse.json(
          { error: "This activation link is invalid or expired. Please ask your library desk for a fresh WhatsApp link." },
          { status: 400 }
        );
      }

      const { data: member, error } = await supabase
        .from("members")
        .select("student_id, name, phone, email, student_pin_updated_at")
        .eq("library_id", library.id)
        .eq("student_id", claim.studentId)
        .maybeSingle();

      if (error) {
        if (isMissingSchemaError(error)) {
          return NextResponse.json(
            { error: "Student accounts migration pending in Supabase." },
            { status: 503 }
          );
        }
        throw error;
      }

      if (!member) {
        return NextResponse.json({ error: "Student record not found." }, { status: 404 });
      }

      const currentFp = buildClaimFingerprint(member.student_pin_updated_at, member.email);
      if (currentFp !== claim.fp) {
        return NextResponse.json(
          {
            error:
              "This activation link has already been used. Please sign in with your Phone + PIN or Google account.",
          },
          { status: 410 }
        );
      }

      const firstName = (member.name || "Student").trim().split(/\s+/)[0];
      return NextResponse.json({
        valid: true,
        student_id: member.student_id,
        firstName,
        maskedPhone: maskPhone(member.phone),
        hasPin: Boolean(member.student_pin_updated_at),
        hasEmail: Boolean(member.email),
        libraryName: library.name,
      });
    }

    // ─── B. ACTIVATE STUDENT ACCOUNT VIA WHATSAPP CLAIM LINK (ATM-Style PIN + Optional Gmail) ───
    if (action === "claim_activate") {
      const claim = verifyStudentClaimToken(body.claim_token);
      if (!claim || claim.libraryId !== library.id) {
        return NextResponse.json(
          { error: "This activation link is invalid or expired. Ask your library desk for a new WhatsApp link." },
          { status: 400 }
        );
      }

      if (!isValidStudentPin(body.pin)) {
        return NextResponse.json(
          { error: "Please choose a 4 to 6 digit numeric PIN." },
          { status: 400 }
        );
      }

      const { data: member, error: memErr } = await supabase
        .from("members")
        .select("student_id, name, phone, email, student_pin_updated_at")
        .eq("library_id", library.id)
        .eq("student_id", claim.studentId)
        .maybeSingle();

      if (memErr) throw memErr;
      if (!member) {
        return NextResponse.json({ error: "Student record not found." }, { status: 404 });
      }

      const currentFp = buildClaimFingerprint(member.student_pin_updated_at, member.email);
      if (currentFp !== claim.fp) {
        return NextResponse.json(
          { error: "This activation link has already been used. Sign in normally below." },
          { status: 410 }
        );
      }

      let linkedEmail: string | null = member.email || null;
      if (body.access_token) {
        const { data: userData, error: userErr } = await supabase.auth.getUser(body.access_token);
        if (userErr || !userData?.user?.email) {
          return NextResponse.json(
            { error: userErr?.message || "Invalid Google account token." },
            { status: 401 }
          );
        }
        linkedEmail = userData.user.email.toLowerCase().trim();
      }

      const nowIso = new Date().toISOString();
      const pinHash = await bcrypt.hash(body.pin.trim(), 10);
      const updates: Record<string, unknown> = {
        student_pin_hash: pinHash,
        student_pin_updated_at: nowIso,
        last_student_login_at: nowIso,
      };
      if (linkedEmail) {
        updates.email = linkedEmail;
      }

      const { error: updateErr } = await supabase
        .from("members")
        .update(updates)
        .eq("library_id", library.id)
        .eq("student_id", member.student_id);

      if (updateErr) throw updateErr;

      const token = createStudentSessionToken({
        libraryId: library.id,
        slug: library.slug,
        studentId: member.student_id,
        memberName: member.name,
        phone: member.phone,
        email: linkedEmail,
        authMethod: linkedEmail && body.access_token ? "google" : "pin",
      });

      const res = NextResponse.json({
        success: true,
        student: {
          student_id: member.student_id,
          name: member.name,
          email: linkedEmail,
        },
      });
      setStudentSessionCookie(res, token);
      return res;
    }

    // ─── C. GOOGLE SIGN-IN (Already-linked accounts OR with valid WhatsApp claim_token ONLY) ───
    if (action === "google_login") {
      if (!body.access_token) {
        return NextResponse.json({ error: "Missing Google access token." }, { status: 400 });
      }

      const { data: userData, error: userErr } = await supabase.auth.getUser(body.access_token);
      if (userErr || !userData?.user?.email) {
        return NextResponse.json(
          { error: userErr?.message || "Invalid or expired Google sign-in token." },
          { status: 401 }
        );
      }

      const verifiedEmail = userData.user.email.toLowerCase().trim();

      // 1. Check if this Google email is already linked to a member in this library
      const { data: linkedMembers, error: emailErr } = await supabase
        .from("members")
        .select("student_id, name, phone, email")
        .eq("library_id", library.id)
        .ilike("email", verifiedEmail)
        .order("student_id", { ascending: false });

      if (emailErr) {
        if (isMissingSchemaError(emailErr)) {
          return NextResponse.json(
            {
              error:
                "Student accounts need the one-time database migration (ADD_STUDENT_ACCOUNTS_AND_REVIEWS.sql) before signing in.",
            },
            { status: 503 }
          );
        }
        throw emailErr;
      }

      let matched: MemberAuthRow | null =
        linkedMembers && linkedMembers.length > 0 ? linkedMembers[0] : null;

      // 2. If not linked yet, REQUIRE a valid single-use WhatsApp claim token (NO blind phone-only linking!)
      if (!matched) {
        const claim = verifyStudentClaimToken(body.claim_token);
        if (!claim || claim.libraryId !== library.id) {
          return NextResponse.json(
            {
              error:
                `Google account (${verifiedEmail}) is not linked to any student here yet. For security, please tap the personal activation link your library sends you on WhatsApp (or sign in with Phone + PIN and link your Gmail inside your account).`,
              needsClaimLink: true,
              email: verifiedEmail,
            },
            { status: 403 }
          );
        }

        const { data: candidate, error: candErr } = await supabase
          .from("members")
          .select("student_id, name, phone, email, student_pin_updated_at")
          .eq("library_id", library.id)
          .eq("student_id", claim.studentId)
          .maybeSingle();

        if (candErr) throw candErr;
        if (!candidate) {
          return NextResponse.json({ error: "Student record not found." }, { status: 404 });
        }

        const currentFp = buildClaimFingerprint(candidate.student_pin_updated_at, candidate.email);
        if (currentFp !== claim.fp) {
          return NextResponse.json(
            { error: "This activation link has already been used. Ask your desk for a new one if needed." },
            { status: 410 }
          );
        }

        const { error: updateErr } = await supabase
          .from("members")
          .update({
            email: verifiedEmail,
            last_student_login_at: new Date().toISOString(),
          })
          .eq("library_id", library.id)
          .eq("student_id", candidate.student_id);

        if (updateErr) throw updateErr;
        matched = { ...candidate, email: verifiedEmail };
      } else {
        await supabase
          .from("members")
          .update({ last_student_login_at: new Date().toISOString() })
          .eq("library_id", library.id)
          .eq("student_id", matched.student_id);
      }

      const token = createStudentSessionToken({
        libraryId: library.id,
        slug: library.slug,
        studentId: matched.student_id,
        memberName: matched.name,
        phone: matched.phone,
        email: verifiedEmail,
        authMethod: "google",
      });

      const res = NextResponse.json({
        success: true,
        student: {
          student_id: matched.student_id,
          name: matched.name,
          email: verifiedEmail,
          authMethod: "google",
        },
      });
      setStudentSessionCookie(res, token);
      return res;
    }

    // ─── D. LINK GOOGLE EMAIL WHEN ALREADY SIGNED IN (e.g. via Phone + PIN) ───
    if (action === "link_google_authenticated") {
      const session = getStudentSession(req, slug);
      if (!session) {
        return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
      }
      if (!body.access_token) {
        return NextResponse.json({ error: "Missing Google access token." }, { status: 400 });
      }

      const { data: userData, error: userErr } = await supabase.auth.getUser(body.access_token);
      if (userErr || !userData?.user?.email) {
        return NextResponse.json(
          { error: userErr?.message || "Invalid or expired Google token." },
          { status: 401 }
        );
      }

      const verifiedEmail = userData.user.email.toLowerCase().trim();
      const { error: updateErr } = await supabase
        .from("members")
        .update({ email: verifiedEmail })
        .eq("library_id", session.libraryId)
        .eq("student_id", session.studentId);

      if (updateErr) throw updateErr;

      const token = createStudentSessionToken({
        libraryId: session.libraryId,
        slug: session.slug,
        studentId: session.studentId,
        memberName: session.memberName,
        phone: session.phone,
        email: verifiedEmail,
        authMethod: session.authMethod,
      });

      const res = NextResponse.json({ success: true, email: verifiedEmail });
      setStudentSessionCookie(res, token);
      return res;
    }

    // ─── E. PHONE + PIN LOGIN (₹0 cost, rate-limited) ───
    if (action === "pin_login") {
      const cleanPhone = normalizePhone10(body.phone || "");
      const rawPin = typeof body.pin === "string" ? body.pin.trim() : "";

      if (!cleanPhone || cleanPhone.length !== 10) {
        return NextResponse.json(
          { error: "Please enter a valid 10-digit mobile number." },
          { status: 400 }
        );
      }
      if (!isValidStudentPin(rawPin)) {
        return NextResponse.json(
          { error: "Please enter your 4 to 6 digit numeric PIN." },
          { status: 400 }
        );
      }

      const rateKey = `student_pin_${ip}_${library.slug}_${cleanPhone}`;
      const rateCheck = await checkSharedRateLimit(rateKey, PIN_RATE_OPTS);
      if (!rateCheck.allowed) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Please try again in 15 minutes." },
          { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSeconds || 900) } }
        );
      }

      const { data: phoneMembers, error: phoneErr } = await supabase
        .from("members")
        .select("student_id, name, phone, email, student_pin_hash")
        .eq("library_id", library.id)
        .or(`phone.eq.${cleanPhone},phone.ilike.%${cleanPhone}%`)
        .order("student_id", { ascending: false });

      if (phoneErr) {
        if (isMissingSchemaError(phoneErr)) {
          return NextResponse.json(
            {
              error:
                "Student accounts need the one-time database migration (ADD_STUDENT_ACCOUNTS_AND_REVIEWS.sql) before signing in.",
            },
            { status: 503 }
          );
        }
        throw phoneErr;
      }

      if (!phoneMembers || phoneMembers.length === 0) {
        await recordSharedFailedAttempt(rateKey, PIN_RATE_OPTS);
        return NextResponse.json({ error: "Invalid mobile number or PIN." }, { status: 401 });
      }

      const membersWithPin = phoneMembers.filter((m) => Boolean(m.student_pin_hash));
      if (membersWithPin.length === 0) {
        return NextResponse.json(
          {
            error:
              "Account not activated yet. Ask your library reception desk to send your personal WhatsApp activation link to set your PIN.",
          },
          { status: 401 }
        );
      }

      const requestedStudentId = body.student_id ? Number(body.student_id) : null;
      const candidates = requestedStudentId
        ? membersWithPin.filter((m) => m.student_id === requestedStudentId)
        : membersWithPin;

      let matched: MemberAuthRow | null = null;
      for (const candidate of candidates) {
        if (candidate.student_pin_hash && (await bcrypt.compare(rawPin, candidate.student_pin_hash))) {
          matched = candidate;
          break;
        }
      }

      if (!matched) {
        await recordSharedFailedAttempt(rateKey, PIN_RATE_OPTS);
        return NextResponse.json({ error: "Invalid mobile number or PIN." }, { status: 401 });
      }

      await resetSharedRateLimit(rateKey);
      await supabase
        .from("members")
        .update({ last_student_login_at: new Date().toISOString() })
        .eq("library_id", library.id)
        .eq("student_id", matched.student_id);

      const token = createStudentSessionToken({
        libraryId: library.id,
        slug: library.slug,
        studentId: matched.student_id,
        memberName: matched.name,
        phone: matched.phone,
        email: matched.email || null,
        authMethod: "pin",
      });

      const res = NextResponse.json({
        success: true,
        student: {
          student_id: matched.student_id,
          name: matched.name,
          email: matched.email || null,
          authMethod: "pin",
        },
      });
      setStudentSessionCookie(res, token);
      return res;
    }

    return NextResponse.json({ error: "Unsupported login action." }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Student sign-in failed." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  clearStudentSessionCookie(res);
  return res;
}
