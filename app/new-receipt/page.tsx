"use client";

import { useEffect, Suspense } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { resolveClientTenantSlugAsync } from "@/lib/clientTenantSlug";

function LegacyNewReceiptRedirect() {
  const pathname = usePathname() || "/new-receipt";
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    resolveClientTenantSlugAsync(pathname, searchParams).then((slug) => {
      if (cancelled) return;
      if (slug) {
        const params = new URLSearchParams(searchParams.toString());
        params.delete("slug");
        const qs = params.toString();
        const query = qs ? `?${qs}` : "";
        router.replace(`/l/${encodeURIComponent(slug)}/new-receipt${query}`);
      } else {
        router.replace("/login");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, searchParams, router]);

  return <p className="text-center py-10 text-xs text-text-muted">Loading admission form...</p>;
}

export default function LegacyNewReceiptPage() {
  return (
    <Suspense fallback={<p className="text-center py-10 text-xs text-text-muted">Loading admission form...</p>}>
      <LegacyNewReceiptRedirect />
    </Suspense>
  );
}
