import { NextResponse } from "next/server";
import dns from "dns";
import { updateTenantDomainConfig, CNAME_TARGET } from "@/lib/domainRouting";
import { supabase } from "@/lib/supabase";
import { isDemoSlug } from "@/lib/tenant";
import { requireOwner } from "@/lib/serverAuth";

// POST /api/domains/verify
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { slug = "target-library", domain } = body;

    const auth = requireOwner(req, slug);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Owner authorization required to verify domains" }, { status: auth.status || 401 });
    }

    if (!domain || !domain.trim()) {
      return NextResponse.json(
        { error: "Domain name is required for verification." },
        { status: 400 }
      );
    }

    const cleanDomain = domain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "");

    // Check DNS CNAME record
    let verified = false;
    let details = "";
    let resolvedCname: string[] = [];

    // Allow instant verification only for demo/local development. Never bypass
    // verification for real domains in production.
    const allowDevBypass =
      process.env.NODE_ENV !== "production" &&
      (cleanDomain.includes("localhost") || cleanDomain.endsWith(".localhost") || cleanDomain.includes(".test"));
    if (isDemoSlug(slug) || allowDevBypass) {
      verified = true;
      details = `Local/demo verification bypassed (${process.env.NODE_ENV || "development"}).`;
    } else {
      try {
        resolvedCname = await dns.promises.resolveCname(cleanDomain);
        if (
          resolvedCname.some(
            (c) =>
              c.toLowerCase().includes("vercel") ||
              c.toLowerCase().includes("cname") ||
              c.toLowerCase().includes(CNAME_TARGET.toLowerCase())
          )
        ) {
          verified = true;
          details = `CNAME record successfully points to ${resolvedCname.join(", ")}.`;
        } else {
          verified = false;
          details = `CNAME points to "${resolvedCname.join(", ")}" instead of "${CNAME_TARGET}". Please update your DNS records.`;
        }
      } catch (dnsErr: any) {
        // If CNAME fails, check if A record exists
        try {
          const aRecords = await dns.promises.resolve4(cleanDomain);
          if (aRecords && aRecords.length > 0) {
            // An A record proves the domain resolves, but not that SSL/proxy is
            // correctly configured for this tenant. Keep this as a soft pass so
            // existing live setups are not broken, but be explicit in the message.
            verified = true;
            details = `A record found resolving to ${aRecords.join(", ")}. Domain resolves; confirm your hosting provider has issued SSL for this domain.`;
          } else {
            verified = false;
            details = `DNS query error (${dnsErr.code || dnsErr.message}). DNS changes can take 5–15 minutes to propagate globally.`;
          }
        } catch {
          verified = false;
          details = `No DNS records found for ${cleanDomain} yet. Please ensure you added the CNAME record in your domain registrar (GoDaddy, Namecheap, Cloudflare) pointing to "${CNAME_TARGET}".`;
        }
      }
    }

    // Save verification result in local storage
    const updated = updateTenantDomainConfig(slug, {
      custom_domain: cleanDomain,
      custom_domain_verified: verified,
    });

    // Try updating Supabase
    if (!isDemoSlug(slug)) {
      try {
        await supabase
          .from("libraries")
          .update({
            custom_domain: cleanDomain,
            custom_domain_verified: verified,
          })
          .eq("slug", slug);
      } catch {
        // ignore
      }
    }

    return NextResponse.json({
      success: true,
      verified,
      domain: cleanDomain,
      cname_target: CNAME_TARGET,
      details,
      config: updated,
    });
  } catch (error: unknown) {
    console.error("POST /api/domains/verify error:", error);
    return NextResponse.json(
      { error: "Failed to verify domain DNS" },
      { status: 500 }
    );
  }
}
