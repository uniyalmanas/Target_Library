import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { isEmailProviderConfigured, sendOtpEmail } from "@/lib/mailer";
import { createOtpChallengeToken, generateOtpCode, maskEmail } from "@/lib/otpAuth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const body = await req.json();
    const rawEmail = typeof body.email === "string" ? body.email.toLowerCase().trim() : "";

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid Gmail or email address." },
        { status: 400 }
      );
    }

    const rateCheck = checkRateLimit(`send_otp_${ip}_${rawEmail}`, {
      windowMs: 15 * 60 * 1000,
      maxAttempts: 5,
      lockoutDurationMs: 15 * 60 * 1000,
    });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Too many OTP requests. Please try again in ${rateCheck.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    if (!isEmailProviderConfigured()) {
      return NextResponse.json(
        {
          emailConfigured: false,
          error:
            "Email OTP delivery is not configured on the server yet (set GMAIL_USER + GMAIL_APP_PASSWORD, BREVO_API_KEY, or RESEND_API_KEY).",
        },
        { status: 503 }
      );
    }

    const otp = generateOtpCode();
    const otpChallengeToken = createOtpChallengeToken({
      email: rawEmail,
      purpose: "signup",
      otp,
    });

    await sendOtpEmail({
      to: rawEmail,
      otp,
      purpose: "signup",
    });

    return NextResponse.json({
      success: true,
      otpChallengeToken,
      maskedEmail: maskEmail(rawEmail),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send verification code" },
      { status: 500 }
    );
  }
}
