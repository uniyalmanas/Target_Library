-- =========================================================================
--   LIBRARYOS: STICKY NOTES TABLE (AIRTIGHT RLS ENABLED)
--   Allows librarians to leave persistent notes about students, seats,
--   pending fees, etc. Protected by RLS (service_role only).
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.library_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_id UUID NOT NULL REFERENCES public.libraries(id) ON DELETE CASCADE,
  student_id INTEGER NULL,
  student_name TEXT NULL,
  seat_number TEXT NULL,
  note_text TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'amber',
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_library_notes_library_id
  ON public.library_notes (library_id, is_resolved, created_at DESC);

ALTER TABLE public.library_notes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.library_notes FROM anon, authenticated, public;
GRANT ALL ON TABLE public.library_notes TO service_role;
