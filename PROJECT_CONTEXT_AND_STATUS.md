# LibraryOS — Project Context, Architecture & Future Roadmap
> **Last Updated:** November 30, 2026  
> **Status:** SuperAdmin Google Auth Verified & Live | CRUD Unblocked | 10-Digit Validation Enforced | Zero-Downtime Multi-Tenant SaaS

---

## 1. Quick Access Links & Production URLs

| Resource | URL / Identifier |
| :--- | :--- |
| **Live Production Web App (Vercel)** | [https://library-ms-three.vercel.app](https://library-ms-three.vercel.app) |
| **SuperAdmin Founder Portal** | [https://library-ms-three.vercel.app/superadmin](https://library-ms-three.vercel.app/superadmin) |
| **Universal Library Sign-In** | [https://library-ms-three.vercel.app/login](https://library-ms-three.vercel.app/login) |
| **Target Library Portal** | [https://library-ms-three.vercel.app/l/target-library](https://library-ms-three.vercel.app/l/target-library) |
| **GitHub Repository** | [https://github.com/uniyalmanas/Target_Library](https://github.com/uniyalmanas/Target_Library) (`main` branch) |
| **Supabase Project Reference** | `yokxobybxdhmqijnipyx` (`https://yokxobybxdhmqijnipyx.supabase.co`) |
| **Supabase SQL Editor** | [https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/sql](https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/sql) |
| **Supabase Auth Providers** | [https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/auth/providers](https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/auth/providers) |
| **Supabase URL Configuration** | [https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/auth/url-configuration](https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/auth/url-configuration) |
| **Google Cloud Credentials** | [https://console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials) |

---

## 2. Platform Authentication Architecture

### A. SuperAdmin (Founder Account)
* **Authorized Email:** `uniyalmanas@gmail.com`
* **Passcode Fallback:** `Manas@12`
* **Privileges:** Master platform-wide authority, tenant provisioning, cross-library impersonation (`isMaster: true`).
* **Google OAuth Flow:**
  1. Triggered via `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: '.../auth/callback?next=/superadmin' } })`.
  2. Supabase signs the user in and exchanges OAuth with Google.
  3. Returns to `/auth/callback`.
  4. Backend `/api/auth/google-session` verifies the Supabase `access_token` and validates `email === 'uniyalmanas@gmail.com'`.
  5. Cryptographically issues signed HTTP-only `library_session` cookie + client localStorage tokens.
  6. Redirects into `/superadmin`.

### B. Library Owners & Front Desk Staff
* **Universal Login:** `/login?slug=<target-slug>` or browse from registered directory.
* **Target Library Default Credentials:**
  * **Owner Passcode:** `TargetOwner2026`
  * **Staff Passcode:** `Target2026`
* **Google OAuth for Owners:**
  * Owners can sign in via **"Continue with Google (Owner / Founder)"**.
  * Backend matches the verified Google account against `libraries.owner_email` or `library_users.email`.
  * If matched, automatically logs them into `/l/<slug>` as **Owner** with full ledger and settings management privileges.
  * Owners can link or update their Google email address inside `/l/<slug>/settings` (under the **Passwords & Security** tab).

---

## 3. Google OAuth & Supabase Settings Configuration

### Google Cloud Console (OAuth 2.0 Web Client)
* **Client ID:** `50005941912-ofsfteobc8ndtcrcuntihq9qm0klmcuh.apps.googleusercontent.com`
* **Application Type:** `Web application`
* **Authorized JavaScript Origins:**
  * `https://library-ms-three.vercel.app`
  * `https://yokxobybxdhmqijnipyx.supabase.co`
  * `http://localhost:3000`
* **Authorized Redirect URIs:**
  * `https://yokxobybxdhmqijnipyx.supabase.co/auth/v1/callback`

### Supabase URL Configuration
* **Site URL:** `https://library-ms-three.vercel.app`
* **Redirect URLs:**
  * `https://library-ms-three.vercel.app/**`
  * `http://localhost:3000/**`

---

## 4. Database Permissions & CRUD Architecture

### Crucial Lesson Learned (RLS Lockdown Fix)
* The Next.js server on Vercel communicates with Supabase using the public key (`anon` PostgreSQL role).
* When `HARDENED_DATABASE_LOCKDOWN.sql` was previously executed, it ran `REVOKE UPDATE ON receipts, members, expenses FROM anon, public;`, which caused:
  * `Error 42501: permission denied for table receipts` whenever librarians vacated a seat.
* **Permanent Resolution:** `supabase/FIX_CRUD_PERMISSIONS.sql` was executed, granting `SELECT, INSERT, UPDATE, DELETE` to `anon` and `authenticated` and disabling RLS on operational tables.
* **API Route Gatekeeping:** Security and multi-tenant isolation are strictly enforced server-side inside Next.js API routes using `requireStaff(req, slug)` and `requireOwner(req, slug)`.

### Role-Based Permissions Summary

| Action | API Route | Allowed Roles |
| :--- | :--- | :--- |
| **Admit Student / New Receipt** | `POST /api/receipts` | Staff & Owner |
| **Vacate Seat / End Subscription** | `PATCH /api/receipts` | Staff & Owner |
| **Edit Receipt / Candidate / Dates** | `PUT /api/receipts` | Staff & Owner *(Modal auto-unlocked for active sessions)* |
| **Delete / Cancel Receipt** | `DELETE /api/receipts` | Staff & Owner |
| **Create Expense** | `POST /api/expenses` | Staff & Owner |
| **Edit / Delete Expense** | `PUT & DELETE /api/expenses` | Staff & Owner |
| **Change Staff / Owner Passcode** | `PUT /api/libraries/[slug]/staff-password` | Owner Only |
| **Update Shifts, UPI ID, Settings** | `PUT /api/libraries/[slug]/settings` | Owner Only |

---

## 5. Form Auto-Save & 10-Digit Mobile Standardization

Inputs across student self-registration, desk receipts, student pass lookup, and edit modals have been standardized for browser form saving and mobile verification:
1. `name="phone"`, `id="student_phone"`, `autoComplete="tel"`, `inputMode="numeric"`.
2. Strict 10-digit capping (`maxLength={10}`, `pattern="[0-9]{10}"`).
3. Visual `+91` country badge prefix and `{phone.length}/10 digits` green status indicator.
4. Auto-spaced 4-digit formatting for 12-digit Aadhaar (`1234 5678 9012`).

---

## 6. Pending Next Step (To Be Executed)

### Link Target Library's Specific Owner Email
When the Target Library owner provides their specific Google email address, run this 2-line SQL in the [Supabase SQL Editor](https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/sql):

```sql
-- Replace 'TARGET_OWNER_EMAIL_HERE' with the actual owner email
UPDATE libraries 
SET owner_email = 'TARGET_OWNER_EMAIL_HERE' 
WHERE slug = 'target-library' OR id = '00000000-0000-0000-0000-000000000001';

UPDATE library_users 
SET email = 'TARGET_OWNER_EMAIL_HERE' 
WHERE library_id = '00000000-0000-0000-0000-000000000001' AND role = 'owner';
```
*(Also update the default in `lib/tenant.ts` if needed).*

---

## 7. Key Files Index

* **Authentication Core:**
  * [lib/auth.ts](file:///D:/library-ms/library-ms/lib/auth.ts) — Client-side session and role helpers.
  * [lib/serverAuth.ts](file:///D:/library-ms/library-ms/lib/serverAuth.ts) — Server-side deterministic HMAC session token signing & verification (`requireStaff`, `requireOwner`).
  * [app/api/auth/google-session/route.ts](file:///D:/library-ms/library-ms/app/api/auth/google-session/route.ts) — Supabase token verification & session issuer for SuperAdmin & Library Owners.
  * [app/auth/callback/page.tsx](file:///D:/library-ms/library-ms/app/auth/callback/page.tsx) — Client OAuth callback, token extraction & instant router redirect.
* **Views & Modals:**
  * [app/superadmin/page.tsx](file:///D:/library-ms/library-ms/app/superadmin/page.tsx) — Founder SaaS console.
  * [app/login/page.tsx](file:///D:/library-ms/library-ms/app/login/page.tsx) — Universal login portal with Google auth & "Forgot Passcode?" modal.
  * [lib/EditReceiptModal.tsx](file:///D:/library-ms/library-ms/lib/EditReceiptModal.tsx) — Universal receipt & candidate editor.
  * [components/views/NewReceiptView.tsx](file:///D:/library-ms/library-ms/components/views/NewReceiptView.tsx) — Front desk student admission receipt form.
  * [app/l/[slug]/join/page.tsx](file:///D:/library-ms/library-ms/app/l/[slug]/join/page.tsx) — Self-service QR entrance registration.
  * [app/l/[slug]/student/page.tsx](file:///D:/library-ms/library-ms/app/l/[slug]/student/page.tsx) — Digital student pass view.
* **Database SQL Scripts:**
  * [supabase/FIX_CRUD_PERMISSIONS.sql](file:///D:/library-ms/library-ms/supabase/FIX_CRUD_PERMISSIONS.sql) — Unblocks CRUD on receipts, members, and expenses.
  * [supabase/ADD_OWNER_EMAIL_AND_GOOGLE_AUTH.sql](file:///D:/library-ms/library-ms/supabase/ADD_OWNER_EMAIL_AND_GOOGLE_AUTH.sql) — Schema migration for owner Google emails.
