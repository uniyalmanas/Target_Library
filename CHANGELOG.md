# LibraryOS — Change Log

All notable changes, fixes, and deployments made to **LibraryOS** (`library-ms`) are tracked here chronologically.

---

## 2026-12-02

### `2ea4544` — Feature & Security Rollout (`main`)
- **Sticky Notes Board:** Added [StickyNotesBoard.tsx](file:///D:/library-ms/library-ms/components/StickyNotesBoard.tsx), `app/api/notes/route.ts`, [CREATE_LIBRARY_NOTES.sql](file:///D:/library-ms/library-ms/supabase/CREATE_LIBRARY_NOTES.sql), and integrated into [app/l/[slug]/page.tsx](file:///D:/library-ms/library-ms/app/l/%5Bslug%5D/page.tsx).
- **Email OTP Authentication:** Added `nodemailer` support via [mailer.ts](file:///D:/library-ms/library-ms/lib/mailer.ts), [otpAuth.ts](file:///D:/library-ms/library-ms/lib/otpAuth.ts), `app/api/auth/send-otp/route.ts`, `app/api/auth/verify-otp/route.ts`, and updated [login/page.tsx](file:///D:/library-ms/library-ms/app/login/page.tsx), [signup/page.tsx](file:///D:/library-ms/library-ms/app/signup/page.tsx), [login/route.ts](file:///D:/library-ms/library-ms/app/api/auth/login/route.ts), and [serverAuth.ts](file:///D:/library-ms/library-ms/lib/serverAuth.ts).
- **Receipt Detail API & Views:** Added `app/api/receipts/[id]/route.ts` and updated [app/receipts/[id]/page.tsx](file:///D:/library-ms/library-ms/app/receipts/%5Bid%5D/page.tsx), [due-fees/route.ts](file:///D:/library-ms/library-ms/app/api/due-fees/route.ts), [DueFeesView.tsx](file:///D:/library-ms/library-ms/components/views/DueFeesView.tsx), [MembersView.tsx](file:///D:/library-ms/library-ms/components/views/MembersView.tsx), and [libraries/route.ts](file:///D:/library-ms/library-ms/app/api/libraries/route.ts).
- **RLS & DB Scripts:** Added [REENABLE_AIRTIGHT_RLS.sql](file:///D:/library-ms/library-ms/supabase/REENABLE_AIRTIGHT_RLS.sql) and updated [FIX_RECEIPTS_SEQUENCE.sql](file:///D:/library-ms/library-ms/supabase/FIX_RECEIPTS_SEQUENCE.sql) and [backup-database.mjs](file:///D:/library-ms/library-ms/scripts/backup-database.mjs).

### `4307af9` — Permanent Vacate/Delete Hardening (`main`)
- **[lib/supabase.ts](file:///D:/library-ms/library-ms/lib/supabase.ts):** Exported `hasServiceRoleKey` so server-side write endpoints can detect missing `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY`.
- **[app/api/receipts/route.ts](file:///D:/library-ms/library-ms/app/api/receipts/route.ts):**
  - `PATCH` and `DELETE` fail immediately with `500` if `hasServiceRoleKey` is `false` (prevents silent RLS `anon` failures).
  - Replaced `.eq("is_vacated", false)` with `.neq("is_vacated", true)` in `PATCH`, `PUT`, and `DELETE` cascade-vacate queries so legacy `is_vacated IS NULL` rows are also cleared.
  - Surfaced cascade-vacate errors instead of swallowing them.
  - Standardized `yesterdayStr` to IST via `computeEndDate(getTodayIST(), -1)` instead of UTC `toISOString()`.
- **[app/api/seats/route.ts](file:///D:/library-ms/library-ms/app/api/seats/route.ts):** Sorted receipts by `end_date desc, receipt_no desc` for deterministic seat status resolution.

### `1157cf2` — Seat 200 & `DELETE /api/receipts` Fix (`main`)
- **[app/api/receipts/route.ts](file:///D:/library-ms/library-ms/app/api/receipts/route.ts):** Stopped `DELETE` from returning a fake `200 OK` when 0 rows were updated (`!updated` now returns `404`), and added cascade-vacate on delete.
- **[lib/supabase.ts](file:///D:/library-ms/library-ms/lib/supabase.ts):** Added `SUPABASE_SECRET_KEY` fallback alongside `SUPABASE_SERVICE_ROLE_KEY`.
- **Supabase Data Fix:** Vacated Receipt `#1050` (`VINDA GUPTA`, `student_id: 854`, `seat_id: 200`) by setting `is_vacated = true`, `end_date = '2026-12-01'`.
