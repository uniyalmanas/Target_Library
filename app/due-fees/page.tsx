"use client";

import { useEffect, Suspense } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { resolveClientTenantSlugAsync } from "@/lib/clientTenantSlug";

function LegacyDueFeesRedirect() {
  const pathname = usePathname() || "/due-fees";
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    resolveClientTenantSlugAsync(pathname, searchParams).then((slug) => {
      if (cancelled) return;
      if (slug) {
        router.replace(`/l/${encodeURIComponent(slug)}/due-fees`);
      } else {
        router.replace("/login");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, searchParams, router]);

  return <div className="p-12 text-center text-xs text-text-muted">Loading due fees register...</div>;
}

export default function LegacyDueFeesPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-text-muted">Loading due fees register...</div>}>
      <LegacyDueFeesRedirect />
    </Suspense>
  );
}
