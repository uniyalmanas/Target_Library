# LibraryOS Code Audit & Fix Report

**Date:** 2026-12-19 (IST)  
**Workspace:** `D:\library-ms\library-ms` (Next.js 16 / React 19 / Supabase)  
**Constraint applied throughout:** **No live database rows/data modified.** No SQL applied to live DB, no secret rotation, no git-history rewrite, no external dashboard/Vercel/Supabase setting changes. Fixes were limited to repo code/config/tests/docs/prepared SQL.

---

## 1. Baseline (before fixes)

### Verification baseline
- `npm run lint`: pass (0 errors, 369 warnings)
- `npx tsc --noEmit`: pass
- `npm test -- --run`: 29/29 passing (5 test files)
- `npm run build`: pass
- `npm audit`: 30 vulnerabilities (4 critical) overall; 16 (1 critical) in prod-only view (before upgrades)
- No CI workflow (`.github/` absent)

### Live checks (read-only)
- `GET /api/receipts` unauthenticated: `401`
- `GET /api/receipts/989` and `GET /api/receipts/1127` unauthenticated (before fix): **200 with real data** (student name, seat, dates, amount, UPI ID, shift config) — confirmed public receipt IDOR/enumeration risk.
- Supabase anon REST `SELECT` probes on `receipts`, `members`, `libraries`, `library_users`: `401` / `42501 permission denied` (DB anon access locked down at time of check).

### Market/readiness verdict (audit)
**4.5/10 — not ready for public self-serve launch.** Suitable only for a founder-managed pilot after hardening.

---

## 2. Problems Found (existing code/system)

### A. Security / Auth / Data Exposure (P0)
1. **Public receipt IDOR / sequential enumeration** (`app/api/receipts/[id]/route.ts`): any unauthenticated caller could fetch `/api/receipts/{n}` and receive real receipt data (including UPI details/library payment identity in response payload) without a valid tenant-bound secret.
2. **Cross-tenant receipt list read** (`app/api/receipts/route.ts`): when `slug` was omitted, staff/owner context could query receipts without being scoped to their own tenant (missing tenant-context enforcement for tenantless non-superadmin sessions).
3. **WhatsApp pass-link Origin poisoning** (`app/api/send-whatsapp/route.ts`): digital pass URL was built from client-supplied `Origin` header; link could be pointed to attacker-controlled domain.
4. **Raw internal error leakage** (multiple API routes): handlers returned `error.message`/DB errors to clients (information disclosure), e.g. receipts, members, dashboard, collections, logs, due-fees, seats, notes, health, libraries, expenses, send-whatsapp, platform-config, admission-requests.
5. **Hardcoded founder superadmin identity fallback** (`app/api/auth/google-session/route.ts`): founder email hardcoded in allowlist.
6. **Legacy plaintext/env password fallbacks** (`app/api/auth/login/route.ts`): kept for compatibility but had no explicit deprecation warning/logging.
7. **Tracked env/secret hygiene risk**: `.env.vercel` exists and is tracked; `.env.example` was incomplete; secrets previously exposed in docs/history (not rotated/rewritten by constraint).

### B. Tenant isolation / data integrity / DB safety
8. **Dangerous SQL script present** (`supabase/FIX_CRUD_PERMISSIONS.sql`): disables RLS and grants anon/authenticated CRUD+DELETE on core tables (catastrophic if applied).
9. **No migration ledger / SQL drift**: many SQL files in `supabase/` with no applied-state ledger; manual/unsafe scripts mixed with hardening scripts.
10. **Potential seat overlap at DB level**: app checks overlaps, but no prepared DB-level exclusion guard was packaged for review; overlap risk remains if concurrent requests bypass app checks.
11. **Expenses schema alignment uncertainty**: needed a prepared idempotent alignment/verification script for live schema drift.

### C. Privacy / browser / PWA
12. **Service worker cached sensitive APIs** (`public/sw.js`): cached `/api/receipts`, `/api/dashboard`, `/api/collections` (and other tenant data) using GET cache; risk of stale/cross-session data exposure on shared devices.
13. **Zoom disabled** (`app/layout.tsx` viewport `maximumScale=1`, `userScalable=false`): accessibility issue.
14. **Geolocation blocked by Permissions-Policy** (`next.config.ts`) while product includes location/near-me features.
15. **PII exposure in exports/UI paths**: Aadhaar/phone and full member details are present in operational flows/exports (business/legal risk; only partially mitigated by access controls).

### D. Product / billing / domain / UX consistency
16. **Trial contradiction (7 vs 21 days)**: code/UI/docs mixed 7-day and 21-day trial messaging (`lib/tenant.ts`, billing UI, docs/README, superadmin labels).
17. **Pricing/plan inconsistency**: ₹299/₹599 vs ₹400/₹600 vs hardcoded labels/defaults across signup, API defaults, billing UI, subscription requests, superadmin.
18. **Manual billing trust model**: screenshot/UTR manual approval (no gateway/webhook/reconciliation/GST invoice) — product/business blocker (not fully solvable by code patch).
19. **Domain verification bypass/weakness** (`app/api/domains/verify/route.ts`): dev/test bypass included `thetargetlibrary`/`test` patterns; A-record presence treated as “SSL active”; local JSON domain storage is fragile on serverless.
20. **Misleading marketing copy** (`app/page.tsx`): “instant 12-digit UTR verification”, “India’s #1…”, “100% Isolated” overstated.
21. **Hardcoded personal defaults/fallbacks** in code/UI (founder UPI/phone/email fallbacks in places).
22. **Student pass link fragility after tightening access**: student-portal receipt links lacked tenant slug/token context.

### E. Ops / quality / dependencies
23. **No CI workflow** for lint/typecheck/test/build.
24. **Dependency vulnerabilities**: Next 16.2.10 and transitive vulns; `npm audit` reported critical/high issues.
25. **Lack of prepared DB verification scripts** for RLS/grants/overlaps/expenses alignment.

---

## 3. Changes Suggested (safe, no-live-data)

### Suggested and implemented (code-safe)
- Replace public receipt access with **signed, tenant-bound pass tokens**; keep legacy links usable but limited/redacted; block blind enumeration.
- Scope receipt-list API to session tenant unless platform superadmin.
- Build WhatsApp pass links server-side using trusted `SITE_URL` + signed token (never client `Origin`).
- Add tenant slug to public receipt links; keep session-based staff access.
- Centralize platform payment/support identity and pricing plan defaults in config/helpers.
- Unify trial messaging/defaults to 21 days across code/UI/docs.
- Gate domain verification bypasses to non-production demo/local only; soften A-record SSL claim.
- Remove raw DB/internal error messages from API responses; log server-side.
- Stop SW caching authenticated/PII APIs; keep only low-risk public endpoints.
- Re-enable zoom; allow geolocation `(self)` only.
- Add CI, complete `.env.example`, ignore `.env.vercel` going forward.
- Quarantine dangerous SQL and add prepared (non-applied) verification/alignment SQL scripts.
- Upgrade Next.js to patched 16.x and run safe `npm audit fix` (non-force), then verify.

### Suggested but NOT executed (manual/external/risky by constraint)
- Rotate/revoke exposed secrets and scrub git history.
- Apply DB SQL fixes/migrations/constraints on live DB.
- `npm audit fix --force` (would break: downgrades `exceljs`, major `vitest` jump).
- Real billing gateway/invoicing/GST/legal/DPA/SLA implementation.
- Vercel domain/SSL provider integration and production env changes.

---

## 4. Changes Implemented

### A. Receipt access hardening (P0)
- **`lib/receiptAccess.ts` (new):** HMAC-SHA256 signed receipt pass token (`receiptNo + slug + expiry`), 30-day TTL, timing-safe verification, server-only secret (`SESSION_SECRET` / `RECEIPT_TOKEN_SECRET`).
- **`app/api/receipts/[id]/route.ts`:** 
  - accepts `?t=` token; validates token against receipt+tenant slug.
  - enforces slug mismatch => 404.
  - unauthenticated access without tenant context => 403 (“secure pass link or staff sign-in required”).
  - legacy unauthenticated slug-only links return limited response (Aadhaar stripped, phone masked, UPI identity hidden, no full public payment identity leak).
  - signed-token unauthenticated access returns full pass data needed for pass/invoice, while still masking Aadhaar/phone.
  - rate limiting retained for unauthenticated access.
  - internal errors logged, generic client error returned.
- **`lib/publicReceiptUrl.ts` (new):** client-safe helper to build receipt path/absolute URL with `slug` from `localStorage.library_last_slug`.
- **`app/receipts/[id]/page.tsx`:** reads `t` token + slug (query/localStorage fallback), sends token/slug to API, shows limited-link notice when tokenless legacy link is used.
- **`app/api/send-whatsapp/route.ts`:** uses trusted `SITE_URL` + signed pass token; no `Origin`-derived URL.
- **Client link updates:** `components/views/NewReceiptView.tsx`, `components/views/MemberProfileView.tsx`, `components/views/DueFeesView.tsx`, `components/views/CollectionsView.tsx`, `lib/DynamicUpiModal.tsx`, `app/l/[slug]/page.tsx` use `receiptAbsoluteUrl(...)` for WA/pass links.
- **Student portal fix:** `app/l/[slug]/student/page.tsx` receipt links now include `?slug=...`.

### B. Tenant scoping / API safety
- **`app/api/receipts/route.ts`:** when `slug` is omitted, non-superadmin sessions are scoped to their own library; tenantless staff/owner context returns 403; superadmin may query cross-tenant.
- **Raw error leakage removed / genericized** in: `app/api/receipts/route.ts`, `app/api/members/route.ts`, `app/api/expenses/route.ts`, `app/api/libraries/route.ts`, `app/api/due-fees/route.ts`, `app/api/collections/route.ts`, `app/api/dashboard/route.ts`, `app/api/notes/route.ts`, `app/api/seats/route.ts`, `app/api/health/route.ts`, `app/api/send-whatsapp/route.ts`, `app/api/admission-requests/route.ts`, `app/api/platform-config/route.ts`, `app/api/logs/route.ts`, `app/api/domains/verify/route.ts`.

### C. Auth/config/platform consistency
- **`app/api/auth/google-session/route.ts`:** superadmin email allowlist now uses `SUPERADMIN_EMAIL` env + documented legacy fallback constant.
- **`lib/platformConfig.ts` (new):** centralized platform UPI/name/support phone + legacy superadmin email constant (env-configurable; compat defaults retained).
- **`app/api/auth/login/route.ts`:** deprecation warnings added for plaintext password fallback and env OWNER/ADMIN password fallback (fallback behavior preserved; bcrypt upgrade-on-login preserved).
- **`lib/pricing.ts` (new):** centralized plan pricing (`299/599`, seat threshold) and plan label.
- **Wired pricing/config:** `app/signup/page.tsx`, `app/api/libraries/route.ts`, `app/api/subscription-requests/route.ts`, `lib/SubscriptionPaymentModal.tsx`, `lib/TenantAccessBarrier.tsx`, `components/settings/BillingTab.tsx`, `components/superadmin/PlatformUpiModal.tsx`, `app/superadmin/page.tsx`.
- **Trial consistency (21 days):** `lib/tenant.ts`, `components/settings/BillingTab.tsx`, `docs/SAAS_ARCHITECTURE.md`, `README.md`, `app/superadmin/page.tsx` (label/default text alignment).

### D. Domain/PWA/UI safety fixes
- **`app/api/domains/verify/route.ts`:** removed unsafe prod bypass for `thetargetlibrary`/`test`/`localhost`; bypass only for demo/local-dev outside production; A-record path now reports “domain resolves; confirm SSL…” (not “SSL active”); generic error response.
- **`public/sw.js`:** cache version bumped (`v6`); removed authenticated/PII API caching; caches only low-risk public endpoints (`/api/libraries`, `/api/platform-config`).
- **`next.config.ts`:** `Permissions-Policy` changed to allow `geolocation=(self)` (camera/mic still blocked).
- **`app/layout.tsx`:** removed zoom-blocking viewport settings (`maximumScale=1`, `userScalable=false`).
- **`app/page.tsx`:** softened misleading claims/copy (UTR instant-verification claim; “India’s #1/100% isolated” wording).
- **`app/l/[slug]/settings/page.tsx`:** removed hardcoded founder owner-email fallback.

### E. Repo hygiene / CI / prepared SQL
- **`.env.example`:** expanded with required/optional env keys and placeholders (no secrets).
- **`.gitignore`:** added `.env.vercel` to prevent future commits (existing tracked file/history not rewritten).
- **`.github/workflows/ci.yml` (new):** CI for install, lint, typecheck, test, build.
- **Quarantined dangerous SQL:** moved `supabase/FIX_CRUD_PERMISSIONS.sql` to `supabase/quarantine/FIX_CRUD_PERMISSIONS.sql` + added warning `supabase/quarantine/README.md`.
- **Prepared SQL (not applied):** `supabase/prepared/01_verify_rls_and_grants.sql`, `supabase/prepared/02_check_seat_overlaps.sql`, `supabase/prepared/03_expenses_schema_alignment.sql`, `supabase/prepared/README.md`.

### F. Dependencies
- Upgraded `next` and `eslint-config-next` from `16.2.10` to `16.5.3`.
- Ran safe `npm audit fix` (non-force).
- Did **not** run `npm audit fix --force` because it would downgrade `exceljs` to `1.7.0` (breaking) and force a major `vitest` jump.

---

## 5. Files Changed / Added (this hardening pass)

### Modified
- `.env.example`
- `.gitignore`
- `README.md`
- `docs/SAAS_ARCHITECTURE.md`
- `package.json` / `package-lock.json`
- `next.config.ts`
- `app/layout.tsx`
- `app/page.tsx`
- `app/receipts/[id]/page.tsx`
- `app/signup/page.tsx`
- `app/superadmin/page.tsx`
- `app/l/[slug]/page.tsx`
- `app/l/[slug]/student/page.tsx`
- `app/l/[slug]/settings/page.tsx`
- `app/api/receipts/[id]/route.ts`
- `app/api/receipts/route.ts`
- `app/api/send-whatsapp/route.ts`
- `app/api/auth/google-session/route.ts`
- `app/api/auth/login/route.ts`
- `app/api/libraries/route.ts`
- `app/api/subscription-requests/route.ts`
- `app/api/domains/verify/route.ts`
- `app/api/members/route.ts`
- `app/api/expenses/route.ts`
- `app/api/dashboard/route.ts`
- `app/api/collections/route.ts`
- `app/api/due-fees/route.ts`
- `app/api/notes/route.ts`
- `app/api/seats/route.ts`
- `app/api/health/route.ts`
- `app/api/logs/route.ts`
- `app/api/admission-requests/route.ts`
- `app/api/platform-config/route.ts`
- `components/settings/BillingTab.tsx`
- `components/superadmin/PlatformUpiModal.tsx`
- `components/views/NewReceiptView.tsx`
- `components/views/MemberProfileView.tsx`
- `components/views/DueFeesView.tsx`
- `components/views/CollectionsView.tsx`
- `lib/DynamicUpiModal.tsx`
- `lib/SubscriptionPaymentModal.tsx`
- `lib/TenantAccessBarrier.tsx`
- `lib/tenant.ts`
- `public/sw.js`
- `tests/launch-readiness.test.ts`
- `tests/api-security.test.ts`

### Added
- `lib/receiptAccess.ts`
- `lib/publicReceiptUrl.ts`
- `lib/pricing.ts`
- `lib/platformConfig.ts`
- `.github/workflows/ci.yml`
- `supabase/prepared/01_verify_rls_and_grants.sql`
- `supabase/prepared/02_check_seat_overlaps.sql`
- `supabase/prepared/03_expenses_schema_alignment.sql`
- `supabase/prepared/README.md`
- `supabase/quarantine/README.md`
- `CODE_AUDIT_AND_FIX_REPORT.md` (this report)

### Moved (quarantined)
- `supabase/FIX_CRUD_PERMISSIONS.sql` -> `supabase/quarantine/FIX_CRUD_PERMISSIONS.sql`

---

## 6. Verification Results (after fixes)

- `npx tsc --noEmit` ✅ pass
- `npm test -- --run` ✅ **5 test files, 34 tests passed**
- `npm run lint` ✅ pass (0 errors, 369 existing warnings)
- `npm run build` ✅ pass (Next.js 16.5.3)

---

## 7. Remaining / Manual Actions (not done, by design)

1. **Rotate exposed secrets and scrub git history** (`.env.vercel` tracked; prior secret exposure in docs/history). Not performed.
2. **Review/apply prepared SQL** in `supabase/prepared/` on backup/staging first (RLS/grants audit, overlap check, expenses alignment). Not applied.
3. **Resolve remaining npm audit vulnerabilities** requiring breaking upgrades (`vitest` major / `exceljs` chain). Not force-fixed.
4. **Billing/compliance/product blockers** still require business/external work: real payment gateway/invoices/reconciliation, GST/legal entity/terms/privacy/DPA/SLA, Aadhaar minimization policy/process.
5. **Domain mapping** is still local JSON-backed (`lib/domainRouting.ts`) for routing compatibility; DB-backed domain source-of-truth + provider SSL integration remains a follow-up (needs careful rollout).
6. **Local PII files** (`librarian_duplicate_check_list.csv`, `backups/*.json`, `scratch/vercel-recovery-codes-*.txt`) were intentionally left untouched.

---

## 8. Safety note

All changes were made to avoid live data modification. The highest-risk DB action scripts were quarantined (not executed), and all DB fixes were provided as prepared SQL for manual review only.
