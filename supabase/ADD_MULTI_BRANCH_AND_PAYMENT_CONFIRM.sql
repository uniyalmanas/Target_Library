-- Multi-Branch Administration & Screenshot-Free Payment Confirmation
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/sql

-- 1. Link child branches to their main/parent brand library
ALTER TABLE libraries
  ADD COLUMN IF NOT EXISTS parent_library_id UUID REFERENCES libraries(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS branch_label TEXT,
  ADD COLUMN IF NOT EXISTS owner_email TEXT;

CREATE INDEX IF NOT EXISTS idx_libraries_parent_library_id
  ON libraries(parent_library_id);

-- 2. Allow subscription payment confirmations without requiring a screenshot
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'subscription_requests'
      AND column_name = 'screenshot_url'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE subscription_requests ALTER COLUMN screenshot_url DROP NOT NULL;
  END IF;
END $$;

-- 3. Optional: link existing Apex branches together under apex.karopadhai.com
UPDATE libraries
SET parent_library_id = '5034139c-7961-4246-abbc-db790ad34ae7',
    subdomain = NULL
WHERE slug IN ('apex-library-hub', 'apex-branch-2')
  AND id <> '5034139c-7961-4246-abbc-db790ad34ae7';
