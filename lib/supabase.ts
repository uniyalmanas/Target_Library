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
