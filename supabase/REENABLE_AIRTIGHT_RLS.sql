-- =========================================================================
--   LIBRARYOS: RE-ENABLE AIRTIGHT RLS & LOCK DOWN PUBLIC POSTGREST ACCESS
--   Fixes Supabase Linter errors:
--     - policy_exists_rls_disabled
--     - rls_disabled_in_public
--
--   IMPORTANT PREREQUISITE:
--   Ensure SUPABASE_SERVICE_ROLE_KEY is set in:
--     1. library-ms/.env.local
--     2. Vercel -> Project Settings -> Environment Variables
--   All Next.js API routes use SUPABASE_SERVICE_ROLE_KEY (service_role),
--   which bypasses RLS. No browser client queries PostgREST tables directly.
-- =========================================================================

-- 1. Enable Row Level Security (RLS) on all LibraryOS tables
ALTER TABLE IF EXISTS public.libraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.library_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.library_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.admission_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.subscription_requests ENABLE ROW LEVEL SECURITY;

-- 2. Drop ALL existing policies (including *_permit_all, *_safe, *_public_*)
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'libraries', 'library_settings', 'library_users',
        'seats', 'members', 'receipts', 'expenses',
        'admission_requests', 'subscription_requests'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- 3. Revoke direct PostgREST privileges from anon / authenticated / public roles
--    With RLS enabled and zero anon/authenticated policies, PostgREST denies all
--    direct browser/bot SELECT, INSERT, UPDATE, and DELETE requests.
REVOKE ALL ON TABLE
  public.libraries,
  public.library_settings,
  public.library_users,
  public.seats,
  public.members,
  public.receipts,
  public.expenses,
  public.admission_requests,
  public.subscription_requests
FROM anon, authenticated, public;

-- 4. Ensure service_role (used by Next.js server API routes) has full access
GRANT ALL ON TABLE
  public.libraries,
  public.library_settings,
  public.library_users,
  public.seats,
  public.members,
  public.receipts,
  public.expenses,
  public.admission_requests,
  public.subscription_requests
TO service_role;

GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- 5. Verification: Confirm rowsecurity = true and 0 permissive policies remain
SELECT
  t.tablename,
  t.rowsecurity AS rls_enabled,
  COUNT(p.policyname) AS policy_count
FROM pg_tables t
LEFT JOIN pg_policies p
  ON p.schemaname = t.schemaname AND p.tablename = t.tablename
WHERE t.schemaname = 'public'
  AND t.tablename IN (
    'libraries', 'library_settings', 'library_users',
    'seats', 'members', 'receipts', 'expenses',
    'admission_requests', 'subscription_requests'
  )
GROUP BY t.tablename, t.rowsecurity
ORDER BY t.tablename;

-- =========================================================================
-- OPTIONAL: LOCK DOWN NON-LIBRARY (CLINIC / EMR / PHARMACY) TABLES
-- If the other app sharing this Supabase project also uses service_role on
-- its backend (and NOT direct browser anon PostgREST queries), uncomment the
-- block below to enable RLS on all remaining public tables and clear the
-- remaining rls_disabled_in_public / sensitive_columns_exposed alerts.
-- =========================================================================
/*
DO $$
DECLARE
  tbl RECORD;
BEGIN
  FOR tbl IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND rowsecurity = false
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);
  END LOOP;
END $$;
*/
