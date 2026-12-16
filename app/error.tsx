"use client";

import { useEffect } from "react";
import Link from "next/link";
import { reportError } from "@/lib/errorReporting";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportError(error, {
      source: "app/error.tsx",
      digest: error.digest,
      route: typeof window !== "undefined" ? window.location.pathname : undefined,
    });
  }, [error]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card-bg border border-panel-border rounded-3xl p-6 sm:p-8 text-center shadow-xl space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-2xl flex items-center justify-center mx-auto">
          ⚠️
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-black text-foreground">Something went wrong</h2>
          <p className="text-xs text-text-muted leading-relaxed">
            An unexpected error occurred while rendering this view. Your data is safe.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="flex-1 py-2.5 px-4 rounded-xl border border-panel-border hover:bg-neutral-500/10 text-xs font-bold transition text-center"
          >
            Go Home
          </Link>
        </div>
      </div>
    </div>
  );
}
