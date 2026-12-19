import { NextResponse } from "next/server";
import { supabase, hasServiceRoleKey } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * Lightweight production health & configuration check.
 * Never exposes secret values.
 */
export async function GET() {
  const envStatus = {
    sessionSecret: Boolean(
      (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) ||
        (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16)
    ),
    supabaseUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL),
    supabaseServiceKey: hasServiceRoleKey,
    superAdminEmail: Boolean(process.env.SUPERADMIN_EMAIL),
  };

  let dbOk = false;
  let dbError: string | null = null;

  try {
    const { error } = await supabase
      .from("libraries")
      .select("id", { count: "exact", head: true })
      .limit(1);

    if (error) {
      console.error("GET /api/health db error:", error);
      dbError = "Database check failed";
    } else {
      dbOk = true;
    }
  } catch (err: unknown) {
    console.error("GET /api/health db exception:", err);
    dbError = "Database connection failed";
  }

  const healthy = dbOk && envStatus.sessionSecret && envStatus.supabaseUrl;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      database: { ok: dbOk, ...(dbError ? { error: dbError } : {}) },
      config: envStatus,
    },
    { status: healthy ? 200 : 503 }
  );
}
