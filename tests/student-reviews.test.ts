import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({
  supabase: {},
}));

import {
  createStudentSessionToken,
  verifyStudentSessionToken,
  getStudentSession,
  isValidStudentPin,
  getPublicReviewerName,
  safeRelativeRedirect,
  buildClaimFingerprint,
  createStudentClaimToken,
  verifyStudentClaimToken,
} from "@/lib/studentAuth";
import { computeReviewSummary, isMissingSchemaError, type PublicLibraryReview } from "@/lib/reviews";

describe("studentAuth", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      SESSION_SECRET: "test-session-secret-key-at-least-32-chars",
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("signs and verifies a valid student session token", () => {
    const token = createStudentSessionToken({
      libraryId: "lib-1",
      slug: "target-library",
      studentId: 42,
      memberName: "Manas Uniyal",
      phone: "9876543210",
      email: "manas@example.com",
      authMethod: "google",
    });

    const verified = verifyStudentSessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.role).toBe("student");
    expect(verified?.studentId).toBe(42);
    expect(verified?.slug).toBe("target-library");
  });

  it("rejects tampered, expired, or wrong-tenant student tokens", () => {
    const token = createStudentSessionToken({
      libraryId: "lib-1",
      slug: "target-library",
      studentId: 42,
      memberName: "Manas Uniyal",
      phone: "9876543210",
      authMethod: "pin",
    });

    expect(verifyStudentSessionToken(`${token}x`)).toBeNull();

    const expired = createStudentSessionToken(
      {
        libraryId: "lib-1",
        slug: "target-library",
        studentId: 42,
        memberName: "Manas Uniyal",
        phone: "9876543210",
        authMethod: "pin",
      },
      -1000
    );
    expect(verifyStudentSessionToken(expired)).toBeNull();

    const req = new Request("https://students.karopadhai.com/api/libraries/students-library/student", {
      headers: { cookie: `student_session=${token}` },
    });
    expect(getStudentSession(req, "target-library")?.studentId).toBe(42);
    expect(getStudentSession(req, "students-library")).toBeNull();
  });

  it("validates 4-6 digit numeric student PINs", () => {
    expect(isValidStudentPin("1234")).toBe(true);
    expect(isValidStudentPin("123456")).toBe(true);
    expect(isValidStudentPin("123")).toBe(false);
    expect(isValidStudentPin("1234567")).toBe(false);
    expect(isValidStudentPin("12ab")).toBe(false);
  });

  it("formats privacy-safe public reviewer names", () => {
    expect(getPublicReviewerName("Manas Uniyal")).toBe("Manas U.");
    expect(getPublicReviewerName("Ananya")).toBe("Ananya");
    expect(getPublicReviewerName("  Rohan   Kumar   Sharma ")).toBe("Rohan S.");
    expect(getPublicReviewerName("")).toBe("Student");
  });

  it("guards relative redirects against open-redirect payloads", () => {
    expect(safeRelativeRedirect("/student", "/")).toBe("/student");
    expect(safeRelativeRedirect("/l/target-library/student", "/")).toBe("/l/target-library/student");
    expect(safeRelativeRedirect("//evil.com", "/student")).toBe("/student");
    expect(safeRelativeRedirect("https://evil.com", "/student")).toBe("/student");
    expect(safeRelativeRedirect("/\\evil.com", "/student")).toBe("/student");
  });

  it("signs, verifies, and auto-invalidates single-use WhatsApp claim tokens", () => {
    const fpInitial = buildClaimFingerprint(null, null);
    const fpAfterPin = buildClaimFingerprint("2026-12-20T10:00:00Z", null);
    const fpAfterEmail = buildClaimFingerprint(null, "rahul@gmail.com");
    expect(fpInitial).not.toBe(fpAfterPin);
    expect(fpInitial).not.toBe(fpAfterEmail);

    const claimToken = createStudentClaimToken({
      libraryId: "lib-1",
      slug: "target-library",
      studentId: 118,
      fp: fpInitial,
    });
    const verified = verifyStudentClaimToken(claimToken);
    expect(verified?.purpose).toBe("student_claim");
    expect(verified?.studentId).toBe(118);
    expect(verified?.fp).toBe(fpInitial);

    // Tampered, expired, and wrong-purpose tokens rejected
    expect(verifyStudentClaimToken(`${claimToken}x`)).toBeNull();
    expect(
      verifyStudentClaimToken(
        createStudentClaimToken(
          { libraryId: "lib-1", slug: "target-library", studentId: 118, fp: fpInitial },
          -1000
        )
      )
    ).toBeNull();
    const sessionToken = createStudentSessionToken({
      libraryId: "lib-1",
      slug: "target-library",
      studentId: 118,
      memberName: "Rahul",
      phone: "9876543210",
      authMethod: "pin",
    });
    expect(verifyStudentClaimToken(sessionToken)).toBeNull();
  });
});

describe("reviews helpers", () => {
  it("computes real average and count without fabricating data", () => {
    expect(computeReviewSummary([])).toEqual({ reviews: [], count: 0, average: null });

    const sample: PublicLibraryReview[] = [
      {
        id: "r1",
        rating: 5,
        title: "Great hall",
        comment: "Very quiet study environment and fast Wi-Fi.",
        display_name: "Manas U.",
        exam_tag: "UPSC",
        owner_reply: null,
        owner_replied_at: null,
        is_verified: true,
        created_at: "2026-12-20T00:00:00Z",
        updated_at: "2026-12-20T00:00:00Z",
      },
      {
        id: "r2",
        rating: 4,
        title: null,
        comment: "Clean desks and good AC throughout the afternoon.",
        display_name: "Ananya K.",
        exam_tag: null,
        owner_reply: "Thank you!",
        owner_replied_at: "2026-12-20T01:00:00Z",
        is_verified: true,
        created_at: "2026-12-20T00:00:00Z",
        updated_at: "2026-12-20T01:00:00Z",
      },
    ];

    const summary = computeReviewSummary(sample);
    expect(summary.count).toBe(2);
    expect(summary.average).toBe(4.5);
  });

  it("detects missing table/column schema errors gracefully", () => {
    expect(isMissingSchemaError({ code: "42P01", message: "relation does not exist" })).toBe(true);
    expect(isMissingSchemaError({ code: "42703", message: "column missing" })).toBe(true);
    expect(isMissingSchemaError({ code: "PGRST205", message: "table not in schema cache" })).toBe(true);
    expect(isMissingSchemaError({ code: "23505", message: "duplicate key" })).toBe(false);
  });
});
