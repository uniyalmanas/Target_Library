-- Enforce: Unique Student ID per person, while allowing family members (different names)
-- to share a single phone number in Target Library.
-- Same (library_id, phone, normalized_name) is strictly blocked at the database level.

DROP INDEX IF EXISTS idx_members_library_unique_phone;

CREATE UNIQUE INDEX IF NOT EXISTS idx_members_library_unique_phone_name
ON members (library_id, phone, lower(btrim(name)))
WHERE library_id = '00000000-0000-0000-0000-000000000001'
  AND phone IS NOT NULL
  AND btrim(phone) <> '';
