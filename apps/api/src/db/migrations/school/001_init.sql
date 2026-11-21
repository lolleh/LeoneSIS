-- ============================================================================
-- SCHOOL DATABASE SCHEMA v1
-- Applied to every newly provisioned school database. Each school owns a
-- completely isolated database containing all of its data.
-- Migration versions are recorded in `_migrations` by the provisioner.
-- ============================================================================

CREATE TYPE user_role AS ENUM ('admin', 'teacher', 'student', 'parent');
CREATE TYPE user_status AS ENUM ('active', 'inactive', 'suspended');
CREATE TYPE gender AS ENUM ('male', 'female', 'other');
CREATE TYPE student_status AS ENUM ('active', 'graduated', 'transferred', 'withdrawn');
CREATE TYPE attendance_status AS ENUM ('present', 'absent', 'late', 'excused');
CREATE TYPE assessment_type AS ENUM ('test', 'ca', 'assignment', 'midterm', 'exam', 'mock', 'external');
CREATE TYPE result_status AS ENUM ('draft', 'submitted', 'approved', 'published');
CREATE TYPE announcement_audience AS ENUM ('all', 'students', 'parents', 'teachers', 'class', 'staff');
CREATE TYPE level AS ENUM ('pre_primary', 'primary', 'jss', 'sss');

-- ── Users & auth ────────────────────────────────────────────────────────────
CREATE TABLE users (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username             TEXT UNIQUE NOT NULL,
  email                TEXT UNIQUE,
  phone                TEXT,
  password_hash        TEXT NOT NULL,
  role                 user_role NOT NULL,
  full_name            TEXT NOT NULL,
  status               user_status NOT NULL DEFAULT 'active',
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  last_login_at        TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE refresh_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_refresh_user ON refresh_tokens(user_id);

CREATE TABLE password_resets (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Students & guardians ───────────────────────────────────────────────────
CREATE TABLE students (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  admission_no    TEXT UNIQUE NOT NULL,          -- auto-generated student ID
  first_name      TEXT NOT NULL,
  middle_name     TEXT,
  last_name       TEXT NOT NULL,
  gender          gender,
  date_of_birth   DATE,
  photo_path      TEXT,
  nationality     TEXT NOT NULL DEFAULT 'Sierra Leonean',
  address         TEXT,
  phone           TEXT,
  email           TEXT,
  admission_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  class_id        UUID,
  stream_id       UUID,
  previous_school TEXT,
  status          student_status NOT NULL DEFAULT 'active',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE guardians (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  first_name TEXT NOT NULL,
  last_name  TEXT NOT NULL,
  phone      TEXT,
  email      TEXT,
  address    TEXT,
  occupation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE guardian_students (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guardian_id        UUID NOT NULL REFERENCES guardians(id) ON DELETE CASCADE,
  student_id         UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  relationship       TEXT NOT NULL DEFAULT 'guardian', -- mother | father | guardian | ...
  is_emergency_contact BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (guardian_id, student_id)
);
CREATE INDEX idx_gs_student ON guardian_students(student_id);

-- ── Academic structure ─────────────────────────────────────────────────────
CREATE TABLE academic_years (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL UNIQUE,               -- e.g. 2025/2026
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE terms (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id UUID NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,               -- Term 1 / Term 2 / Term 3
  seq              INT NOT NULL,
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  is_current       BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (academic_year_id, seq)
);

CREATE TABLE classes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT NOT NULL,                   -- e.g. "Class 5", "JSS 2", "SSS 3"
  level        level NOT NULL,                  -- pre_primary | primary | jss | sss
  seq          INT NOT NULL DEFAULT 0,          -- ordering + promotion order
  next_class_id UUID REFERENCES classes(id) ON DELETE SET NULL, -- promotion target
  UNIQUE (name)
);

CREATE TABLE streams (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id  UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,                      -- A / B / West / East ...
  UNIQUE (class_id, name)
);

CREATE TABLE subjects (
  id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE,
  name TEXT NOT NULL
);

CREATE TABLE class_subjects (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id   UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  UNIQUE (class_id, subject_id)
);

CREATE TABLE teacher_assignments (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_id         UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id       UUID REFERENCES subjects(id) ON DELETE CASCADE,
  academic_year_id UUID REFERENCES academic_years(id) ON DELETE CASCADE,
  is_class_teacher BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (teacher_id, class_id, subject_id, academic_year_id)
);
CREATE INDEX idx_ta_class ON teacher_assignments(class_id);

-- ── Timetable ──────────────────────────────────────────────────────────────
CREATE TABLE timetable_slots (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id   UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  stream_id  UUID REFERENCES streams(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  teacher_id UUID REFERENCES users(id) ON DELETE SET NULL,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 5), -- Mon..Fri
  start_time TIME NOT NULL,
  end_time   TIME NOT NULL,
  room       TEXT
);

-- ── Attendance ─────────────────────────────────────────────────────────────
CREATE TABLE attendance (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id      UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id        UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id      UUID REFERENCES subjects(id) ON DELETE SET NULL,
  attendance_date DATE NOT NULL,
  session         TEXT NOT NULL DEFAULT 'general', -- general | lesson period label
  status          attendance_status NOT NULL,
  note            TEXT,
  marked_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, attendance_date, session, subject_id)
);
CREATE INDEX idx_att_class_date ON attendance(class_id, attendance_date);
CREATE INDEX idx_att_student ON attendance(student_id, attendance_date DESC);

-- ── Examinations & grading ─────────────────────────────────────────────────
CREATE TABLE assessment_definitions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  term_id    UUID NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,                     -- "Test 1", "Midterm", "End of Term Exam"
  type       assessment_type NOT NULL,
  max_marks  NUMERIC(6,2) NOT NULL DEFAULT 100,
  weight     NUMERIC(5,2) NOT NULL DEFAULT 0,   -- % contribution to term total
  subject_id UUID REFERENCES subjects(id) ON DELETE CASCADE, -- NULL = all subjects
  class_id   UUID REFERENCES classes(id) ON DELETE CASCADE,  -- NULL = all classes
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE results (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id  UUID NOT NULL REFERENCES assessment_definitions(id) ON DELETE CASCADE,
  student_id     UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  score          NUMERIC(6,2),
  status         result_status NOT NULL DEFAULT 'draft',
  comment        TEXT,                            -- teacher's remark for this piece
  entered_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  submitted_at   TIMESTAMPTZ,
  approved_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at    TIMESTAMPTZ,
  published_at   TIMESTAMPTZ,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (assessment_id, student_id)
);
CREATE INDEX idx_results_student ON results(student_id);
CREATE INDEX idx_results_status ON results(status);

CREATE TABLE report_comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  term_id    UUID NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES subjects(id) ON DELETE CASCADE, -- NULL = headteacher comment
  teacher_id UUID REFERENCES users(id) ON DELETE SET NULL,
  comment    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, term_id, subject_id)
);

CREATE TABLE grade_boundaries (
  id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grade   TEXT NOT NULL,      -- A / B / 1-9 ...
  min_pct NUMERIC(5,2) NOT NULL,
  max_pct NUMERIC(5,2) NOT NULL,
  points  INT,
  remark  TEXT,
  seq     INT NOT NULL DEFAULT 0
);

-- ── Library ────────────────────────────────────────────────────────────────
CREATE TABLE library_resources (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title          TEXT NOT NULL,
  author         TEXT,
  category       TEXT NOT NULL DEFAULT 'textbook', -- textbook | past_paper | revision | study_guide | reading | waec_syllabus | bece_syllabus
  subject_id     UUID REFERENCES subjects(id) ON DELETE SET NULL,
  class_id       UUID REFERENCES classes(id) ON DELETE SET NULL,
  description    TEXT,
  file_path      TEXT NOT NULL,
  cover_path     TEXT,
  file_size      BIGINT NOT NULL DEFAULT 0,
  allow_download BOOLEAN NOT NULL DEFAULT true,
  uploaded_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_lib_class ON library_resources(class_id);

-- ── Messaging ──────────────────────────────────────────────────────────────
CREATE TABLE conversations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject    TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE conversation_participants (
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at    TIMESTAMPTZ,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX idx_cp_user ON conversation_participants(user_id);

CREATE TABLE messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body            TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_msg_conv ON messages(conversation_id, created_at);

CREATE TABLE announcements (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  audience   announcement_audience NOT NULL DEFAULT 'all',
  class_id   UUID REFERENCES classes(id) ON DELETE CASCADE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL DEFAULT 'general', -- absence_alert | result_published | message | general
  title      TEXT NOT NULL,
  body       TEXT,
  link       TEXT,
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notif_user ON notifications(user_id, created_at DESC);

-- ── Documents (birth certificates, transfers, transcripts...) ──────────────
CREATE TABLE student_documents (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id   UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL DEFAULT 'other', -- admission | birth_certificate | transfer | transcript | other
  file_path    TEXT NOT NULL,
  file_size    BIGINT NOT NULL DEFAULT 0,
  uploaded_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Fees (schema prepared for Phase 5 financial module) ────────────────────
CREATE TABLE fee_structures (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id   UUID REFERENCES classes(id) ON DELETE CASCADE,
  term_id    UUID REFERENCES terms(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,                     -- "Tuition", "Levies"
  amount     NUMERIC(12,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE invoices (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  term_id     UUID REFERENCES terms(id) ON DELETE SET NULL,
  amount_due  NUMERIC(12,2) NOT NULL,
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  status      TEXT NOT NULL DEFAULT 'unpaid',   -- unpaid | partial | paid
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id  UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount      NUMERIC(12,2) NOT NULL,
  method      TEXT NOT NULL DEFAULT 'cash',     -- cash | orange_money | africell_money | bank
  reference   TEXT,
  recorded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  paid_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── School settings & audit ────────────────────────────────────────────────
CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id         BIGSERIAL PRIMARY KEY,
  user_id    UUID,
  action     TEXT NOT NULL,
  entity     TEXT,
  entity_id  TEXT,
  details    JSONB,
  ip         INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_created ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_action ON audit_logs(action);

-- ── Foreign keys added after all tables exist ──────────────────────────────
ALTER TABLE students
  ADD CONSTRAINT fk_student_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_student_stream FOREIGN KEY (stream_id) REFERENCES streams(id) ON DELETE SET NULL;
