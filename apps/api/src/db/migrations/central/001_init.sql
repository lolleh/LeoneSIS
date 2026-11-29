-- Central platform database schema (sis_platform)
-- Tracks registered schools, platform admins, subscriptions and platform audits.

CREATE TABLE IF NOT EXISTS platform_users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      TEXT UNIQUE NOT NULL,
  email         TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'super_admin', -- super_admin | support
  status        TEXT NOT NULL DEFAULT 'active',      -- active | inactive
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS schools (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code             TEXT UNIQUE NOT NULL,             -- short tenant code, used in JWT + DB name
  name             TEXT NOT NULL,
  registration_no  TEXT,
  school_type      TEXT NOT NULL DEFAULT 'private',  -- government | government_assisted | private | mission | community
  education_level  TEXT NOT NULL DEFAULT 'combined', -- pre_primary | primary | jss | sss | combined
  address          TEXT,
  chiefdom         TEXT,
  district         TEXT,
  region           TEXT,                             -- western_area | northern | southern | eastern
  phone            TEXT,
  email            TEXT,
  headteacher_name TEXT,
  logo_path        TEXT,
  primary_color    TEXT NOT NULL DEFAULT '#1d4ed8',
  secondary_color  TEXT NOT NULL DEFAULT '#0ea5e9',
  db_name          TEXT UNIQUE NOT NULL,
  status           TEXT NOT NULL DEFAULT 'active',   -- active | suspended | inactive
  current_academic_year_id UUID,                     -- mirrored from school DB for convenience (informational)
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform_audit_logs (
  id         BIGSERIAL PRIMARY KEY,
  actor_id   UUID,
  actor_type TEXT NOT NULL DEFAULT 'platform_admin', -- platform_admin | school_user
  action     TEXT NOT NULL,
  entity     TEXT,
  entity_id  TEXT,
  school_code TEXT,
  details    JSONB,
  ip         INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Future SaaS billing (schema prepared, not enforced for now) ──────────
CREATE TABLE IF NOT EXISTS subscription_plans (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT UNIQUE NOT NULL,
  max_students  INT,
  max_users     INT,
  price_monthly NUMERIC(10,2),
  currency      TEXT NOT NULL DEFAULT 'SLE',
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS school_subscriptions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  plan_id     UUID REFERENCES subscription_plans(id),
  status      TEXT NOT NULL DEFAULT 'trial', -- trial | active | expired
  starts_on   DATE,
  ends_on     DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_schools_status ON schools(status);
CREATE INDEX IF NOT EXISTS idx_platform_audit_created ON platform_audit_logs(created_at DESC);
