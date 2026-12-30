"use client";

import { useEffect, Suspense } from "react";
import { useParams, usePathname, useSearchParams, useRouter } from "next/navigation";
import { resolveClientTenantSlugAsync } from "@/lib/clientTenantSlug";

function LegacyMemberProfileRedirect() {
  const params = useParams();
  const pathname = usePathname() || "/members";
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = params?.id as string;

  useEffect(() => {
    let cancelled = false;
    resolveClientTenantSlugAsync(pathname, searchParams).then((slug) => {
      if (cancelled) return;
      if (slug && id) {
        router.replace(`/l/${encodeURIComponent(slug)}/members/${id}`);
      } else {
        router.replace("/login");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [id, pathname, searchParams, router]);

  return <p className="text-neutral-400 text-center py-10">Loading member profile...</p>;
}

export default function LegacyMemberProfilePage() {
  return (
    <Suspense fallback={<p className="text-neutral-400 text-center py-10">Loading member profile...</p>}>
      <LegacyMemberProfileRedirect />
    </Suspense>
  );
}
