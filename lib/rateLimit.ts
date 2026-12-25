import { supabase } from "@/lib/supabase";

/**
 * Sliding window rate limiter & brute-force protection.
 * Uses Supabase `rate_limits` table when available for cross-instance Vercel serverless consistency,
 * with automatic in-memory fallback.
 */

interface RateLimitRecord {
  count: number;
  resetAt: number;
  lockedUntil?: number;
}

const rateLimitMap = new Map<string, RateLimitRecord>();

// Clean up expired entries every 5 minutes to prevent memory leaks
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of rateLimitMap.entries()) {
      if (now > record.resetAt && (!record.lockedUntil || now > record.lockedUntil)) {
        rateLimitMap.delete(key);
      }
    }
  }, 5 * 60 * 1000);
}

export interface RateLimitOptions {
  windowMs?: number;        // Window duration in ms (default: 15 minutes)
  maxAttempts?: number;     // Max allowed attempts before lockout (default: 5)
  lockoutDurationMs?: number; // Lockout duration if limit exceeded (default: 15 minutes)
}

/**
 * Checks whether an action for a specific key (e.g. IP + role + slug) is allowed.
 */
export function checkRateLimit(
  key: string,
  options: RateLimitOptions = {}
): { allowed: boolean; remaining: number; retryAfterSeconds?: number } {
  const maxAttempts = options.maxAttempts || 5;
  const lockoutDurationMs = options.lockoutDurationMs || 15 * 60 * 1000;

  const now = Date.now();
  const record = rateLimitMap.get(key);

  if (!record) {
    return { allowed: true, remaining: maxAttempts };
  }

  // Check if currently locked out
  if (record.lockedUntil && now < record.lockedUntil) {
    const retryAfterSeconds = Math.ceil((record.lockedUntil - now) / 1000);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  // If window has passed, reset record
  if (now > record.resetAt) {
    rateLimitMap.delete(key);
    return { allowed: true, remaining: maxAttempts };
  }

  if (record.count >= maxAttempts) {
    // Apply lockout
    record.lockedUntil = now + lockoutDurationMs;
    const retryAfterSeconds = Math.ceil(lockoutDurationMs / 1000);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - record.count),
  };
}

/**
 * Records a failed attempt for the given key.
 */
export function recordFailedAttempt(
  key: string,
  options: RateLimitOptions = {}
): { allowed: boolean; remaining: number; retryAfterSeconds?: number } {
  const windowMs = options.windowMs || 15 * 60 * 1000;
  const maxAttempts = options.maxAttempts || 5;
  const lockoutDurationMs = options.lockoutDurationMs || 15 * 60 * 1000;

  const now = Date.now();
  let record = rateLimitMap.get(key);

  if (!record || now > record.resetAt) {
    record = {
      count: 1,
      resetAt: now + windowMs,
    };
    rateLimitMap.set(key, record);
    return { allowed: true, remaining: maxAttempts - 1 };
  }

  record.count += 1;

  if (record.count >= maxAttempts) {
    record.lockedUntil = now + lockoutDurationMs;
    const retryAfterSeconds = Math.ceil(lockoutDurationMs / 1000);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - record.count),
  };
}

/**
 * Resets the attempt counter upon successful authentication.
 */
export function resetRateLimit(key: string): void {
  rateLimitMap.delete(key);
}

/**
 * Extracts client IP, preferring trusted platform/proxy headers over spoofable x-forwarded-for.
 */
export function getClientIp(req: Request): string {
  const vercelForwarded = req.headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const ip = vercelForwarded.split(",")[0].trim();
    if (ip) return ip;
  }
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp?.trim()) {
    return cfIp.trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp?.trim()) {
    return realIp.trim();
  }
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const ip = forwarded.split(",")[0].trim();
    if (ip) return ip;
  }
  return "127.0.0.1";
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds?: number;
}

/**
 * Serverless-safe shared rate limit check (Supabase-backed with in-memory fallback).
 */
export async function checkSharedRateLimit(
  key: string,
  options: RateLimitOptions = {}
): Promise<RateLimitResult> {
  const maxAttempts = options.maxAttempts || 5;
  const lockoutDurationMs = options.lockoutDurationMs || 15 * 60 * 1000;
  const now = Date.now();

  try {
    const { data, error } = await supabase
      .from("rate_limits")
      .select("count, reset_at, locked_until")
      .eq("key", key)
      .maybeSingle();

    if (error) {
      return checkRateLimit(key, options);
    }

    if (!data) {
      return { allowed: true, remaining: maxAttempts };
    }

    if (data.locked_until && now < Number(data.locked_until)) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil((Number(data.locked_until) - now) / 1000),
      };
    }

    if (now > Number(data.reset_at)) {
      await supabase.from("rate_limits").delete().eq("key", key);
      return { allowed: true, remaining: maxAttempts };
    }

    if (data.count >= maxAttempts) {
      const lockedUntil = now + lockoutDurationMs;
      await supabase
        .from("rate_limits")
        .update({ locked_until: lockedUntil, updated_at: new Date().toISOString() })
        .eq("key", key);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(lockoutDurationMs / 1000),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - data.count),
    };
  } catch {
    return checkRateLimit(key, options);
  }
}

/**
 * Records a failed attempt in the shared Supabase store (with in-memory fallback).
 */
export async function recordSharedFailedAttempt(
  key: string,
  options: RateLimitOptions = {}
): Promise<RateLimitResult> {
  const windowMs = options.windowMs || 15 * 60 * 1000;
  const maxAttempts = options.maxAttempts || 5;
  const lockoutDurationMs = options.lockoutDurationMs || 15 * 60 * 1000;
  const now = Date.now();

  try {
    const { data, error } = await supabase
      .from("rate_limits")
      .select("count, reset_at")
      .eq("key", key)
      .maybeSingle();

    if (error) {
      return recordFailedAttempt(key, options);
    }

    if (!data || now > Number(data.reset_at)) {
      await supabase.from("rate_limits").upsert({
        key,
        count: 1,
        reset_at: now + windowMs,
        locked_until: null,
        updated_at: new Date().toISOString(),
      });
      return { allowed: true, remaining: maxAttempts - 1 };
    }

    const nextCount = Number(data.count) + 1;
    const lockedUntil = nextCount >= maxAttempts ? now + lockoutDurationMs : null;

    await supabase
      .from("rate_limits")
      .update({
        count: nextCount,
        locked_until: lockedUntil,
        updated_at: new Date().toISOString(),
      })
      .eq("key", key);

    if (lockedUntil) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(lockoutDurationMs / 1000),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - nextCount),
    };
  } catch {
    return recordFailedAttempt(key, options);
  }
}

/**
 * Resets the shared attempt counter upon successful authentication.
 */
export async function resetSharedRateLimit(key: string): Promise<void> {
  resetRateLimit(key);
  try {
    await supabase.from("rate_limits").delete().eq("key", key);
  } catch {
    // ignore fallback
  }
}
