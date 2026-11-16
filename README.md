# SL School Link — Multi-School Student Information System

A production-ready, multi-tenant **Student Information System (SIS)** for schools in
Sierra Leone. Every school gets its **own dedicated PostgreSQL database** — student
records, attendance, examinations, a digital PDF library, messaging and announcements —
under one central platform.

Built for Sierra Leone by default: `Africa/Freetown` timezone, `SLE` currency,
NPSE/BECE/WASSCE exam types, national districts/regions, and WAEC-style grading.

---

## Architecture

```
┌────────────┐   HTTPS    ┌─────────────────────────┐
│  Browser   │───────────▶│  API (Express + TS)      │──▶ central DB  (sis_platform)
│ React+Vite │            │  JWT auth, RBAC, upload  │──▶ school DB 1 (sis_school_xxx)
└────────────┘            └─────────────────────────┘──▶ school DB 2 (sis_school_yyy) …
```

- **Multi-tenancy:** database-per-school. The school is resolved **server-side** from
  the central `schools` table (never from client input). Registering a school
  provisions an isolated database, applies migrations, and seeds defaults.
- **RBAC:** `admin`, `teacher`, `student`, `parent`. Teachers only see their assigned
  classes; parents only their own children; students only their own records.
- **Stack:** Express 4 + TypeScript (raw parameterized SQL via `pg`, no ORM),
  React 18 + Vite + Tailwind 4 + Recharts + react-pdf.
- **Migrations:** plain `.sql` files applied per-database and tracked in `_migrations`.

### Monorepo layout

| Path                     | Purpose                                        |
| ------------------------ | ---------------------------------------------- |
| `apps/api`               | Express API (`src/modules/*` per domain)       |
| `apps/web`               | React SPA (15 pages, role-aware navigation)    |
| `apps/api/src/db/migrations/{central,school}` | SQL schema migrations     |
| `scripts/seed-demo.ts`   | Seeds a demo school with realistic data        |
| `apps/api/test/api.test.mjs` | 15 end-to-end API tests (incl. tenant isolation) |

### Feature modules (all implemented & tested)

- **Platform console** — register schools (auto-provisioning), suspend/reactivate, cross-school dashboard, audit log
- **Students** — registration with auto admission numbers (`YYYY/0001`), CSV import, transfer/promotion, guardians, documents
- **Staff & users** — admin/teacher accounts, password resets, activation, audit trail
- **Academics** — years, terms, classes, streams, subjects, teacher assignments, promotion chains
- **Attendance** — per-session roster marking, duplicate-safe upserts, automatic absence notifications to parents, per-class reports
- **Examinations** — weighted assessment definitions, draft → submit → approve → publish workflow, report cards with class ranking, editable WAEC-style grade boundaries
- **Library** — PDF upload (max 30 MB), in-browser PDF.js reader, download permissions, tenant-scoped file storage
- **Messaging** — teacher↔parent conversations, whole-class broadcast to parents/students, announcements, in-app notifications
- **Dashboards** — role-specific (admin charts, teacher to-dos, student summary, parent per-child cards)
- **Timetable** — weekly grid with teacher double-booking prevention
- **Settings** — school branding (colours), Sierra Leone regional defaults, feature toggles

---

## Quick start (development)

Prerequisites: **Node 20+**, **Docker**.

```bash
# 1. Install dependencies
npm install

# 2. Start PostgreSQL
npm run db:up          # docker compose up -d  (user sis_app / sis_dev_password)

# 3. Configure environment
cp .env.example .env   # defaults work out of the box for development

# 4. Run the API (auto-creates the central DB, migrations, platform admin)
npm run dev:api        # → http://localhost:4000

# 5. Run the web app in a second terminal
npm run dev:web        # → http://localhost:5173 (proxies /api to :4000)

# 6. Optional: seed a demo school with data
npm run seed:demo
```

### Demo credentials (after `npm run seed:demo`)

On the login page, select **Freetown Model Academy**:

| Role    | Username          | Password       |
| ------- | ----------------- | -------------- |
| Admin   | `demo_admin`      | `Admin@2026!`  |
| Teacher | `demo_teacher`    | `Teach@2026!`  |
| Student | `fatmata.20250001`| `Stud@2026!`   |
| Parent  | `demo_parent`     | `Parent@2026!` |

The **first platform administrator** is bootstrapped automatically on first API boot —
check the API log for the generated username/password. To regenerate, delete the row
from `platform_users` and restart the API.

### Tests

```bash
PLATFORM_PASS='<platform-admin-password>' npm test
```

15 end-to-end tests cover: provisioning, school-scoped authentication, RBAC,
tenant isolation across databases, duplicate attendance protection, the full
exam approval workflow, parent/child data isolation, messaging, library streaming
and instant suspension cutoff.

---

## Production deployment (Docker)

```bash
# .env must set strong secrets
JWT_ACCESS_SECRET=<64 random chars>
JWT_REFRESH_SECRET=<64 random chars>

docker compose --profile full up -d --build
# → http://localhost:4000  (the API serves the built React app)
```

The stack starts empty: open `/platform-login`, sign in as the platform admin
(bootstrap credentials are printed to the API log on first boot) and register the
first school — its database is created and migrated automatically.

### Environment variables

| Variable              | Default            | Notes                                  |
| --------------------- | ------------------ | -------------------------------------- |
| `POSTGRES_HOST/PORT`  | `localhost:5432`   |                                        |
| `POSTGRES_USER/PASSWORD` | `sis_app` / `sis_dev_password` | change in production     |
| `POSTGRES_DB` / `CENTRAL_DB` | `sis_platform` | central platform database           |
| `SCHOOL_DB_PREFIX`    | `sis_school_`      | prefix for per-school databases        |
| `PORT`                | `4000`             | API port                               |
| `JWT_ACCESS_SECRET`   | dev default        | **required** in production             |
| `JWT_REFRESH_SECRET`  | dev default        | **required** in production             |
| `ACCESS_TOKEN_TTL`    | `30m`              |                                        |
| `REFRESH_TOKEN_TTL_DAYS` | `7`             |                                        |
| `UPLOAD_DIR`          | `./data/uploads`   | library PDFs / photos (mount a volume) |
| `WEB_DIST_DIR`        | *(unset)*          | set to serve the built SPA from the API|

### Backups

Each school database is an ordinary PostgreSQL database. Recommended schedule:

```bash
# Nightly dump of every database (cron example)
for db in $(psql -U sis_app -d sis_platform -tAc "SELECT datname FROM pg_database WHERE datname LIKE 'sis_school_%'"); do
  pg_dump -U sis_app "$db" | gzip > "/backups/$(date +%F)_${db}.sql.gz"
done
pg_dump -U sis_app sis_platform | gzip > "/backups/$(date +%F)_sis_platform.sql.gz"
```

Also back up the uploads volume (`data/uploads`) — it holds library PDFs and photos.

---

## Security notes

- Refresh tokens are httpOnly cookies scoped to `/api/auth` plus a rotating body copy.
- Password reset uses single-use 8-character codes with short expiry.
- Rate limiting on auth endpoints; helmet security headers; parameterized SQL everywhere.
- Tenant resolution never trusts client input: the school is embedded in the signed
  JWT and re-validated against the central database on every request.
- Suspended schools are cut off instantly (status checked per request).
