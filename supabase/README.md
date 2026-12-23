# Supabase SQL Directory Guide

> **Safety Rule:** Live libraries run on this database. Never run any `.sql` file against production without taking a backup first and reviewing the script.

## Folder Structure
- **`prepared/`** — Reviewed verification & alignment scripts ([prepared/README.md](./prepared/README.md)). Start with `01_verify_rls_and_grants.sql` and `02_check_seat_overlaps.sql` (both read-only).
- **`quarantine/`** — Dangerous legacy scripts that must **never** be executed on production ([quarantine/README.md](./quarantine/README.md)).

## Key Root Scripts (Reference Only)
- **Base & SaaS Schema:** `migration.sql`, `saas_migration.sql`, `saas_fix_seats.sql`, `expenses.sql`, `subscription_requests.sql`
- **Feature Extensions:** `ADD_PUBLIC_WEBSITE.sql`, `ADD_SECTIONS_AND_UI_STYLE.sql`, `ADD_OWNER_EMAIL_AND_GOOGLE_AUTH.sql`, `ADD_FEE_VARIANCE_COLUMNS.sql`, `ADD_FEE_VERIFICATION.sql`, `ADD_STUDENT_ACCOUNTS_AND_REVIEWS.sql`, `CREATE_AUDIT_LOGS.sql`, `CREATE_LIBRARY_NOTES.sql`, `custom_domains.sql`
- **Security & Performance:** `AIRTIGHT_DATABASE_SECURITY.sql`, `AIRTIGHT_TENANT_DB_CONSTRAINTS.sql`, `ENFORCE_STRICT_TENANT_ISOLATION.sql`, `ENFORCE_UNIQUE_MEMBER_PHONE.sql`, `REENABLE_AIRTIGHT_RLS.sql`, `ADD_RATE_LIMITS.sql`, `PERFORMANCE_INDEXES.sql`
