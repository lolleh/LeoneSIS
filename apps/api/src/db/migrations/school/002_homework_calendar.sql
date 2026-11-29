-- ── Homework / assignments posted by teachers ─────────────────────────────
CREATE TABLE homework (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id    UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id  UUID REFERENCES subjects(id) ON DELETE SET NULL,
  teacher_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  description TEXT,
  due_date    DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_homework_class ON homework(class_id, due_date DESC);

-- ── School calendar: holidays, exams, meetings, events ────────────────────
CREATE TYPE calendar_event_type AS ENUM ('holiday', 'exam', 'meeting', 'event', 'deadline');

CREATE TABLE calendar_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT NOT NULL,
  event_type  calendar_event_type NOT NULL DEFAULT 'event',
  start_date  DATE NOT NULL,
  end_date    DATE,                              -- inclusive; NULL = single day
  description TEXT,
  created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_calendar_start ON calendar_events(start_date);
