import { createClient } from "@supabase/supabase-js";

const supabaseUrl = (
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL
)!;
const isServer = typeof window === "undefined";
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

if (isServer && !serviceKey && process.env.NODE_ENV !== "test") {
  console.warn(
    "[Supabase] SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY is not set on the server. Falling back to publishable key; RLS policies will block privileged server operations."
  );
}

const supabaseKey = (isServer && serviceKey)
  ? serviceKey
  : (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY)!;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Missing Supabase env vars. Check .env.local has NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
  );
}

export const hasServiceRoleKey = Boolean(serviceKey);

export const supabase = createClient(supabaseUrl, supabaseKey);

const publicKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  supabaseKey;

/** Explicit publishable/anon client for public reads and client-side OAuth. */
export const supabasePublic = createClient(supabaseUrl, publicKey);

let cachedAdminClient: ReturnType<typeof createClient> | null = null;

/**
 * Returns a strict server-only Supabase admin client.
 * Throws in production if SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY is missing.
 */
export function getSupabaseAdmin() {
  if (!isServer) {
    throw new Error("getSupabaseAdmin() must only be called on the server.");
  }
  if (!serviceKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for privileged server operations.");
    }
    return supabase;
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(supabaseUrl, serviceKey);
  }
  return cachedAdminClient;
}
