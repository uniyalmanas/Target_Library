"use client";

import { useEffect, Suspense } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { resolveClientTenantSlugAsync } from "@/lib/clientTenantSlug";

function LegacyExpensesRedirect() {
  const pathname = usePathname() || "/expenses";
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    resolveClientTenantSlugAsync(pathname, searchParams).then((slug) => {
      if (cancelled) return;
      if (slug) {
        const month = searchParams.get("month");
        const query = month ? `?month=${encodeURIComponent(month)}` : "";
        router.replace(`/l/${encodeURIComponent(slug)}/expenses${query}`);
      } else {
        router.replace("/login");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, searchParams, router]);

  return <div className="p-12 text-center text-xs text-text-muted">Loading expense ledger...</div>;
}

export default function LegacyExpensesPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-text-muted">Loading expense ledger...</div>}>
      <LegacyExpensesRedirect />
    </Suspense>
  );
}
