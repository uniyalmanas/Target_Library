-- =========================================================================
--   FIX CRUD PERMISSIONS & UNBLOCK VACATING SEATS
--   Permanently fixes: "permission denied for table receipts"
--   Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/sql
-- =========================================================================

-- 1. Grant SELECT, INSERT, UPDATE, DELETE privileges to anon & authenticated
GRANT SELECT, INSERT, UPDATE, DELETE ON receipts TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON members TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON expenses TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON seats TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON libraries TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON library_settings TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON admission_requests TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON subscription_requests TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON library_users TO anon, authenticated;

-- 2. Grant usage on all sequences so primary key auto-increment works
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. Disable Row Level Security on operational tables so Next.js server can perform CRUD without restriction
ALTER TABLE IF EXISTS receipts DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS members DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS expenses DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS seats DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS libraries DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS library_settings DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS admission_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS subscription_requests DISABLE ROW LEVEL SECURITY;

-- 4. In case RLS remains active, create comprehensive permissive policies for all operations
DO $$
BEGIN
  -- Receipts
  DROP POLICY IF EXISTS "receipts_permit_all" ON receipts;
  CREATE POLICY "receipts_permit_all" ON receipts FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  
  -- Members
  DROP POLICY IF EXISTS "members_permit_all" ON members;
  CREATE POLICY "members_permit_all" ON members FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  
  -- Expenses
  DROP POLICY IF EXISTS "expenses_permit_all" ON expenses;
  CREATE POLICY "expenses_permit_all" ON expenses FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  
  -- Seats
  DROP POLICY IF EXISTS "seats_permit_all" ON seats;
  CREATE POLICY "seats_permit_all" ON seats FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  
  -- Libraries
  DROP POLICY IF EXISTS "libraries_permit_all" ON libraries;
  CREATE POLICY "libraries_permit_all" ON libraries FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  
  -- Library Settings
  DROP POLICY IF EXISTS "settings_permit_all" ON library_settings;
  CREATE POLICY "settings_permit_all" ON library_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
END $$;
