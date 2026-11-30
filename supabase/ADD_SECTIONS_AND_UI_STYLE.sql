-- =========================================================================
--   ADD SECTIONS_CONFIG & SEAT_UI_STYLE TO LIBRARY_SETTINGS
--   Allows custom floor zones (e.g. Ground Floor, 1st Floor) and seat styling
--   to be stored permanently in Supabase PostgreSQL.
-- =========================================================================

ALTER TABLE IF EXISTS library_settings 
  ADD COLUMN IF NOT EXISTS sections_config JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS seat_ui_style TEXT DEFAULT 'classic';
