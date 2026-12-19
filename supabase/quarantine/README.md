# Quarantined SQL scripts

These scripts are **dangerous** and must **not** be applied to a live/production database.

## `FIX_CRUD_PERMISSIONS.sql`
- Disables Row Level Security on core tables.
- Grants broad CRUD/DELETE privileges to `anon` and `authenticated`.
- This reverses the platform's tenant-isolation model and can expose live library data.

If you need to recover access, use the reviewed scripts in `supabase/` (especially `REENABLE_AIRTIGHT_RLS.sql`) and the prepared verification scripts in `supabase/prepared/`, after taking a backup and reviewing with the project owner.
