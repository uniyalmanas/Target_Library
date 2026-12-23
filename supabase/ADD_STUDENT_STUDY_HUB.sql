-- Additive-only migration for KaroPadhai AI Study Hub (Phase 2)
-- Safe to run on live databases: creates two new tables only, leaves all existing tables untouched.

CREATE TABLE IF NOT EXISTS student_quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL,
  exam TEXT NOT NULL,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium',
  score INTEGER NOT NULL CHECK (score >= 0),
  total_questions INTEGER NOT NULL CHECK (total_questions > 0),
  weak_topics TEXT[] NOT NULL DEFAULT '{}',
  study_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_quiz_attempts_member
  ON student_quiz_attempts (library_id, student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS student_study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL,
  display_name TEXT NOT NULL,
  exam_tag TEXT,
  minutes INTEGER NOT NULL CHECK (minutes > 0 AND minutes <= 240),
  study_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_study_sessions_leaderboard
  ON student_study_sessions (library_id, study_date DESC, student_id);

ALTER TABLE student_quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_study_sessions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'student_quiz_attempts' AND policyname = 'service_role_full_student_quiz_attempts'
  ) THEN
    CREATE POLICY service_role_full_student_quiz_attempts
      ON student_quiz_attempts
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'student_study_sessions' AND policyname = 'service_role_full_student_study_sessions'
  ) THEN
    CREATE POLICY service_role_full_student_study_sessions
      ON student_study_sessions
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;
