-- Enforce: Unique Student ID per person across ALL library branches,
-- while allowing family members (different names) to share a single phone number.
-- Same (library_id, phone, lower(btrim(name))) is strictly blocked at the database level.

DROP INDEX IF EXISTS idx_members_library_unique_phone;
DROP INDEX IF EXISTS idx_members_library_unique_phone_name;

CREATE UNIQUE INDEX IF NOT EXISTS idx_members_library_unique_phone_name
ON members (library_id, phone, lower(btrim(name)))
WHERE phone IS NOT NULL
  AND btrim(phone) <> '';
