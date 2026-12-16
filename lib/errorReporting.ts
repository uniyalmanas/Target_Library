export interface ErrorContext {
  source?: string;
  route?: string;
  slug?: string;
  digest?: string;
  extra?: Record<string, unknown>;
}

/**
 * Structured error logger with optional Sentry/webhook forwarding.
 * Never logs secrets or raw request bodies.
 */
export function reportError(err: unknown, context: ErrorContext = {}): void {
  const message = err instanceof Error ? err.message : String(err);
  const stack = err instanceof Error ? err.stack : undefined;

  const payload = {
    level: "error",
    timestamp: new Date().toISOString(),
    message,
    ...(stack ? { stack: stack.split("\n").slice(0, 6).join("\n") } : {}),
    ...context,
  };

  console.error("[LibraryOS Error]", JSON.stringify(payload));

  // Optional external alerting webhook (e.g. Discord/Slack/Sentry relay)
  const webhookUrl =
    typeof process !== "undefined" ? process.env.ERROR_WEBHOOK_URL : undefined;
  if (webhookUrl && typeof fetch === "function") {
    fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }
}
