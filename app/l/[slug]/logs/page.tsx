"use client";

import { use } from "react";
import LogsView from "@/components/views/LogsView";

export default function TenantLogsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  return <LogsView tenantSlug={slug} />;
}
