-- Immutable (append-only) Audit Logs table for Library Owners
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  actor_role TEXT NOT NULL DEFAULT 'staff',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NULL,
  summary TEXT NOT NULL,
  before_data JSONB NULL,
  after_data JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_library_created
ON audit_logs (library_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_library_action
ON audit_logs (library_id, action);

-- Append-only permissions for Next.js server (anon/authenticated)
ALTER TABLE audit_logs DISABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON audit_logs TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE audit_logs_id_seq TO anon, authenticated;
