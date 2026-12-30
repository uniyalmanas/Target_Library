"use client";

import { useEffect, Suspense } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { resolveClientTenantSlugAsync } from "@/lib/clientTenantSlug";

function LegacyCollectionsRedirect() {
  const pathname = usePathname() || "/collections";
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    resolveClientTenantSlugAsync(pathname, searchParams).then((slug) => {
      if (cancelled) return;
      if (slug) {
        const date = searchParams.get("date");
        const query = date ? `?date=${encodeURIComponent(date)}` : "";
        router.replace(`/l/${encodeURIComponent(slug)}/collections${query}`);
      } else {
        router.replace("/login");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, searchParams, router]);

  return <div className="p-12 text-center text-xs text-text-muted">Loading collections ledger...</div>;
}

export default function LegacyDailyCollectionsPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-text-muted">Loading collections ledger...</div>}>
      <LegacyCollectionsRedirect />
    </Suspense>
  );
}
