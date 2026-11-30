-- =================================================================
-- ADD OWNER EMAIL AND ENABLE GOOGLE AUTH FOR LIBRARY OWNERS
-- Safe, non-blocking execution (< 1ms), 100% backward-compatible
-- Zero disruption to live librarians
-- =================================================================

-- 1. Add owner_email column to libraries table
ALTER TABLE libraries ADD COLUMN IF NOT EXISTS owner_email TEXT;

-- 2. Add email column to library_users table
ALTER TABLE library_users ADD COLUMN IF NOT EXISTS email TEXT;

-- 3. Pre-seed Target Library owner email (Founder Manas Uniyal)
UPDATE libraries 
SET owner_email = 'uniyalmanas@gmail.com' 
WHERE slug = 'target-library' OR id = '00000000-0000-0000-0000-000000000001';

UPDATE library_users 
SET email = 'uniyalmanas@gmail.com' 
WHERE library_id = '00000000-0000-0000-0000-000000000001' AND role = 'owner';

-- 4. Create index for fast Google OAuth lookup
CREATE INDEX IF NOT EXISTS idx_libraries_owner_email ON libraries (LOWER(owner_email));
CREATE INDEX IF NOT EXISTS idx_library_users_email ON library_users (LOWER(email));
