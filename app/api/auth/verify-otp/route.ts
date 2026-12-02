import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, resetRateLimit } from "@/lib/rateLimit";
import { createSessionToken } from "@/lib/serverAuth";
import {
  createTrustedDeviceToken,
  createVerifiedEmailToken,
  TRUSTED_DEVICE_COOKIE,
  TRUSTED_DEVICE_MAX_AGE_SECONDS,
  verifyOtpChallengeToken,
} from "@/lib/otpAuth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rateCheck = checkRateLimit(`verify_otp_${ip}`, {
      windowMs: 15 * 60 * 1000,
      maxAttempts: 8,
      lockoutDurationMs: 15 * 60 * 1000,
    });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Too many invalid OTP attempts. Please try again in ${rateCheck.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const otpChallengeToken =
      typeof body.otpChallengeToken === "string" ? body.otpChallengeToken : "";
    const otp = typeof body.otp === "string" ? body.otp.trim() : "";

    if (!otpChallengeToken || !/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { error: "Please enter the 6-digit verification code." },
        { status: 400 }
      );
    }

    const payload = verifyOtpChallengeToken(otpChallengeToken, otp);
    if (!payload) {
      return NextResponse.json(
        { error: "Invalid or expired verification code. Please try again." },
        { status: 401 }
      );
    }

    resetRateLimit(`verify_otp_${ip}`);

    if (payload.purpose === "signup") {
      return NextResponse.json({
        verified: true,
        email: payload.email,
        verifiedEmailToken: createVerifiedEmailToken(payload.email),
      });
    }

    // Login purpose: issue session cookie + trusted device cookie
    const sessionUser = {
      role: payload.role || ("owner" as const),
      username: payload.username,
      fullName: payload.fullName,
      libraryId: payload.libraryId,
      slug: payload.slug,
      isMaster: false,
    };

    const sessionToken = createSessionToken(sessionUser);
    const trustedDeviceToken = createTrustedDeviceToken({
      email: payload.email,
      slug: payload.slug || "",
      role: sessionUser.role,
    });

    const response = NextResponse.json({
      success: true,
      user: sessionUser,
      token: sessionToken,
    });

    response.cookies.set("library_session", sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    response.cookies.set(TRUSTED_DEVICE_COOKIE, trustedDeviceToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: TRUSTED_DEVICE_MAX_AGE_SECONDS,
    });

    return response;
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to verify OTP" },
      { status: 500 }
    );
  }
}
