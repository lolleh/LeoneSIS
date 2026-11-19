-- Enrollment workflow + teacher professional profiles.
-- Applied lazily to existing school databases on the next API process start.

ALTER TABLE users ADD COLUMN IF NOT EXISTS qualifications TEXT;

CREATE TABLE IF NOT EXISTS teacher_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cert_teacher ON teacher_certificates(teacher_id);
