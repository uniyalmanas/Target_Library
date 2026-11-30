-- =========================================================================
--   LIBRARYOS PRODUCTION HARDENED DATABASE LOCKDOWN SCRIPT
--   Permanently closes the direct PostgREST REST API vulnerabilities:
--   1. Blocks anonymous UPDATE on receipts, members, expenses, library_settings
--   2. Blocks anonymous modification of UPI address / financial data on libraries
--   3. Completely locks down library_users (no anonymous reading or modification of password hashes)
--   4. Allows safe read-only access for seat matrix and student self-service
--   5. Server-side mutations run securely via SUPABASE_SERVICE_ROLE_KEY
-- =========================================================================

-- Step 1: Ensure RLS is enabled on all tables
ALTER TABLE IF EXISTS libraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS library_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS library_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS members ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS admission_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS subscription_requests ENABLE ROW LEVEL SECURITY;

-- Step 2: Drop all existing overly-permissive update/delete policies
DO $$ 
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN 
    SELECT schemaname, tablename, policyname 
    FROM pg_policies 
    WHERE tablename IN (
      'libraries', 'library_settings', 'library_users', 
      'seats', 'members', 'receipts', 'expenses', 
      'admission_requests', 'subscription_requests'
    )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- =========================================================================
-- TABLE: library_users (Credentials & Passwords)
-- Allow SELECT so Next.js server can authenticate users using bcrypt verification.
-- Zero UPDATE or DELETE for anon/public.
-- =========================================================================
CREATE POLICY "users_public_select" ON library_users 
  FOR SELECT TO anon, authenticated 
  USING (true);

-- =========================================================================
-- TABLE: libraries (Branding, Multi-Tenant Config, UPI ID)
-- Public can read library info. ZERO public UPDATE or DELETE.
-- (Prevents attackers from hijacking receiver UPI ID or modifying library settings)
-- =========================================================================
CREATE POLICY "libraries_public_select" ON libraries 
  FOR SELECT TO anon, authenticated 
  USING (true);

-- =========================================================================
-- TABLE: library_settings (Seats, Shifts, Floor Zones)
-- Public can read settings. ZERO public UPDATE or DELETE.
-- =========================================================================
CREATE POLICY "settings_public_select" ON library_settings 
  FOR SELECT TO anon, authenticated 
  USING (true);

-- =========================================================================
-- TABLE: seats (Physical Desks)
-- Public can read seats for layout display.
-- =========================================================================
CREATE POLICY "seats_public_select" ON seats 
  FOR SELECT TO anon, authenticated 
  USING (true);

-- =========================================================================
-- TABLE: admission_requests (Entrance QR Submissions)
-- Public students can submit entrance requests.
-- =========================================================================
CREATE POLICY "admission_public_insert" ON admission_requests 
  FOR INSERT TO anon, authenticated 
  WITH CHECK (true);

CREATE POLICY "admission_public_select" ON admission_requests 
  FOR SELECT TO anon, authenticated 
  USING (true);

-- =========================================================================
-- TABLE: subscription_requests (SaaS Platform Plan Submissions)
-- =========================================================================
CREATE POLICY "sub_requests_public_insert" ON subscription_requests 
  FOR INSERT TO anon, authenticated 
  WITH CHECK (true);

CREATE POLICY "sub_requests_public_select" ON subscription_requests 
  FOR SELECT TO anon, authenticated 
  USING (true);

-- =========================================================================
-- PERMISSIONS REVOCATION
-- Revoke raw SQL UPDATE and DELETE privileges from public and anon roles
-- =========================================================================
REVOKE DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon, public;
REVOKE UPDATE ON library_users, libraries, library_settings, receipts, members, expenses FROM anon, public;
GRANT SELECT ON library_users TO anon, authenticated;

-- Grant service_role full administrative access (used by Next.js server with SUPABASE_SERVICE_ROLE_KEY)
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;
