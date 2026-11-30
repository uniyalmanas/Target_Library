-- =========================================================================
-- RUN THIS IN SUPABASE SQL EDITOR TO RESTORE INSTANT LOGIN ACCESS:
-- =========================================================================
GRANT SELECT ON library_users TO anon, authenticated;
DROP POLICY IF EXISTS "users_public_select" ON library_users;
CREATE POLICY "users_public_select" ON library_users FOR SELECT TO anon, authenticated USING (true);
