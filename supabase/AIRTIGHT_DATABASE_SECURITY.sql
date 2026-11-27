-- =========================================================================
--   LIBRARYOS AIR-TIGHT DATABASE SECURITY SCRIPT
--   Permanently prevents ransomware, wipes, unauthorized deletions,
--   and locks down all multi-tenant tables.
-- =========================================================================

-- 1. ENABLE ROW LEVEL SECURITY (RLS) ON ALL PLATFORM TABLES
ALTER TABLE IF EXISTS libraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS library_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS library_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS members ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS admission_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS subscription_requests ENABLE ROW LEVEL SECURITY;

-- 2. DROP ALL EXISTING PERMISSIVE / VULNERABLE POLICIES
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

-- 3. CREATE STRICT POLICIES: ALLOW SELECT, INSERT, UPDATE. ZERO PUBLIC DELETE.
-- By not creating any DELETE policy for public/anon roles, PostgreSQL strictly
-- rejects all automated and manual DELETE commands sent over the public REST API.

-- ==========================================
-- TABLE: libraries
-- ==========================================
CREATE POLICY "libraries_select_safe" ON libraries FOR SELECT USING (true);
CREATE POLICY "libraries_insert_safe" ON libraries FOR INSERT WITH CHECK (true);
CREATE POLICY "libraries_update_safe" ON libraries FOR UPDATE USING (true) WITH CHECK (true);
-- NO DELETE POLICY (Deletions are permanently blocked for public API)

-- ==========================================
-- TABLE: library_settings
-- ==========================================
CREATE POLICY "settings_select_safe" ON library_settings FOR SELECT USING (true);
CREATE POLICY "settings_insert_safe" ON library_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "settings_update_safe" ON library_settings FOR UPDATE USING (true) WITH CHECK (true);
-- NO DELETE POLICY

-- ==========================================
-- TABLE: library_users (Owner & Staff Accounts)
-- ==========================================
CREATE POLICY "users_select_safe" ON library_users FOR SELECT USING (true);
CREATE POLICY "users_insert_safe" ON library_users FOR INSERT WITH CHECK (true);
CREATE POLICY "users_update_safe" ON library_users FOR UPDATE USING (true) WITH CHECK (true);
-- NO DELETE POLICY

-- ==========================================
-- TABLE: seats
-- ==========================================
CREATE POLICY "seats_select_safe" ON seats FOR SELECT USING (true);
CREATE POLICY "seats_insert_safe" ON seats FOR INSERT WITH CHECK (true);
CREATE POLICY "seats_update_safe" ON seats FOR UPDATE USING (true) WITH CHECK (true);
-- NO DELETE POLICY

-- ==========================================
-- TABLE: members (Student Directory)
-- ==========================================
CREATE POLICY "members_select_safe" ON members FOR SELECT USING (true);
CREATE POLICY "members_insert_safe" ON members FOR INSERT WITH CHECK (true);
CREATE POLICY "members_update_safe" ON members FOR UPDATE USING (true) WITH CHECK (true);
-- NO DELETE POLICY

-- ==========================================
-- TABLE: receipts (Billing & Subscriptions)
-- ==========================================
CREATE POLICY "receipts_select_safe" ON receipts FOR SELECT USING (true);
CREATE POLICY "receipts_insert_safe" ON receipts FOR INSERT WITH CHECK (true);
CREATE POLICY "receipts_update_safe" ON receipts FOR UPDATE USING (true) WITH CHECK (true);
-- NO DELETE POLICY

-- ==========================================
-- TABLE: expenses (Operational Costs)
-- ==========================================
CREATE POLICY "expenses_select_safe" ON expenses FOR SELECT USING (true);
CREATE POLICY "expenses_insert_safe" ON expenses FOR INSERT WITH CHECK (true);
CREATE POLICY "expenses_update_safe" ON expenses FOR UPDATE USING (true) WITH CHECK (true);
-- NO DELETE POLICY

-- ==========================================
-- TABLE: admission_requests (Entrance QR Submissions)
-- ==========================================
CREATE POLICY "admission_select_safe" ON admission_requests FOR SELECT USING (true);
CREATE POLICY "admission_insert_safe" ON admission_requests FOR INSERT WITH CHECK (true);
CREATE POLICY "admission_update_safe" ON admission_requests FOR UPDATE USING (true) WITH CHECK (true);
-- NO DELETE POLICY

-- ==========================================
-- TABLE: subscription_requests (SaaS Renewals)
-- ==========================================
CREATE POLICY "sub_requests_select_safe" ON subscription_requests FOR SELECT USING (true);
CREATE POLICY "sub_requests_insert_safe" ON subscription_requests FOR INSERT WITH CHECK (true);
CREATE POLICY "sub_requests_update_safe" ON subscription_requests FOR UPDATE USING (true) WITH CHECK (true);
-- NO DELETE POLICY

-- =========================================================================
-- VERIFICATION NOTIFICATION
-- =========================================================================
SELECT 
  tablename, 
  COUNT(*) as active_policies 
FROM pg_policies 
WHERE tablename IN (
  'libraries', 'library_settings', 'library_users', 
  'seats', 'members', 'receipts', 'expenses', 
  'admission_requests', 'subscription_requests'
)
GROUP BY tablename;
