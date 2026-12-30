"use client";

import { useEffect, Suspense } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { resolveClientTenantSlugAsync } from "@/lib/clientTenantSlug";

function LegacyDashboardRedirect() {
  const pathname = usePathname() || "/dashboard";
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    resolveClientTenantSlugAsync(pathname, searchParams).then((slug) => {
      if (cancelled) return;
      if (slug) {
        router.replace(`/l/${encodeURIComponent(slug)}/dashboard`);
      } else {
        router.replace("/login");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, searchParams, router]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
    </div>
  );
}

export default function LegacyDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
        </div>
      }
    >
      <LegacyDashboardRedirect />
    </Suspense>
  );
}
