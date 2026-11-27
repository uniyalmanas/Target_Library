/**
 * In-memory sliding window rate limiter & brute-force protection.
 * Protects login, registration, and sensitive endpoints against credential stuffing and DoS.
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
  const windowMs = options.windowMs || 15 * 60 * 1000;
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
 * Extracts client IP from standard request headers.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }
  return "127.0.0.1";
}
