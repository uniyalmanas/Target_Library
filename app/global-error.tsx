"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/errorReporting";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportError(error, {
      source: "app/global-error.tsx",
      digest: error.digest,
    });
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-neutral-950 text-white flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-3xl p-8 text-center shadow-2xl space-y-4">
          <div className="text-3xl">⚠️</div>
          <h2 className="text-lg font-bold">Application Error</h2>
          <p className="text-xs text-neutral-400">
            Something unexpected happened. Please reload the page.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer"
          >
            Reload App
          </button>
        </div>
      </body>
    </html>
  );
}
