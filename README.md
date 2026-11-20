# NextSIS — Multi-School Student Information System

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
- **Students** — enrollment into PS / JSS / SSS with auto admission numbers (`YYYY/0001`),
  student + parent portal accounts created in the same workflow, multi-child parent
  linking, CSV import, transfer/promotion, guardians, documents
- **Staff & users** — admin/teacher accounts, qualifications, certificate uploads
  (PDF/image) with view/delete, password resets, activation, audit trail
- **Academics** — years, terms, classes, streams, subjects, teacher assignments, promotion chains
- **School structure** — canonical Sierra Leone 6+3+3 classes (PS Class 1–6, JSS 1–3,
  SSS 1–3) and a starter PS/JSS/SSS subject catalogue; both seed idempotently from
  the "Subjects & Structure" page
- **Rooms** — every PS/JSS class has Room A & Room B; SSS streams (Science, Commerce,
  Art) each have two rooms; the enrollment form assigns a class, stream and room
- **Parent portal** — switch between linked children to view one child's data at a time;
  parents can be linked to existing students from the Parents page, and new parent
  accounts can be given custom credentials during enrollment
- **Attendance** — per-session roster marking, duplicate-safe upserts, automatic absence notifications to parents, per-class reports
- **Examinations** — weighted assessment definitions, draft → submit → approve → publish workflow, report cards with class ranking, editable WAEC-style grade boundaries
- **Library** — PDF upload (max 30 MB), in-browser PDF.js reader, download permissions, tenant-scoped file storage
- **Messaging** — teacher↔parent/student conversations, whole-class broadcast to parents/students, replies from any participant (including students) with up to 5 file attachments (10 MB each), participant-only downloads, announcements, in-app notifications
- **Fees** — fee structures (school-wide or per class), term invoice generation, payment recording (cash / Orange Money / Afrimoney / bank / cheque), collection summary, parent & student fee visibility
- **Homework** — teachers post assignments to their assigned classes with due dates; students and parents see their own; students with portal accounts are notified
- **School calendar** — holidays, exams, meetings and deadlines with a year-grouped view; admins curate
- **Analytics** — per-class ranking and per-subject performance (averages, WAEC-style grade distribution) over approved results
- **Branding** — school logo upload shown on the login page and sidebar (publicly fetchable by school code)
- **Subscriptions** — platform admins manage trial/active/expired lifecycles per school; expiry blocks access instantly
- **Dashboards** — role-specific (admin charts, teacher to-dos, student summary, parent per-child cards)
- **Student self-service** — "My Attendance" page with a personal summary and full history; Sign out is always visible in the header
- **Timetable** — weekly grid with teacher double-booking prevention
- **Settings** — school branding (colours, logo), Sierra Leone regional defaults, feature toggles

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

# 6. Seed the nine sample schools (idempotent)
npm run seed:demo

# To wipe all schools and rebuild only the sample set:
npm run seed:demo -- --reset
# To remove only non-sample schools (e.g. schools created by E2E tests):
npm run seed:demo -- --clean
```

### Sample schools and demo credentials

`npm run seed:demo` creates exactly these nine schools:

- Holy Trinity Secondary School
- Prince of Wales Secondary School
- Sierra Leone Grammar School
- Annie Walsh Memorial School
- Albert Academy
- St. Joseph's Secondary School
- Providence International High School
- Koidu Girls Secondary School
- Christ the King College (CKC)

**Providence International High School** is the only sample school with a Primary
section (Class 1–6); it also has JSS 1–3 and SSS 1–3. The other eight have JSS 1–3
and SSS 1–3 only. Every school gets an admin, two teachers (with qualifications),
two parent accounts (each linked to three children) and six students with portal
accounts, rooms, results and attendance.

The same credentials work in every school — select the school first on the login page:

| Role    | Username                    | Password      |
| ------- | --------------------------- | ------------- |
| Admin   | `admin`                     | `Admin@2026!` |
| Admin (all schools) | `vlolleh`       | `password`    |
| Teacher | `teacher1` / `teacher2`     | `password`    |
| Student | `student1` … `student6`     | `password`    |
| Parent  | `parent1` / `parent2`       | `password`    |

`vlolleh` is Vamba Lolleh's account. Because each school has its own database, the seed
script creates/verifies it in **every** school database, so the same username and
password works whichever school you select on the login page. It is also bootstrapped
as a **platform administrator** on API startup, so the same credentials work at
`/platform-login`. From the platform console, click a school name to edit its details
or view every student enrolled there (searchable by name or admission number).
The **Users** tab lists every account in that school (admin, teacher, student, parent)
and lets the platform admin reset any of their passwords; existing sessions are
revoked on reset.

The **first platform administrator** is bootstrapped automatically on first API boot —
check the API log for the generated username/password. To regenerate, delete the row
from `platform_users` and restart the API.

### Tests

```bash
PLATFORM_PASS='<platform-admin-password>' npm test
```

20 end-to-end tests cover: provisioning, school-scoped authentication, RBAC,
tenant isolation across databases, duplicate attendance protection, the full
exam approval workflow, parent/child data isolation, messaging, library streaming,
instant suspension cutoff, the fees workflow (structures → invoices → payments →
parent visibility), homework scoping, the school calendar, subscription expiry
enforcement and public logo serving.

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

### Notifications (email / SMS)

In-app notifications are always written. External delivery activates when the
corresponding environment variables are set, and is always best-effort
(a delivery failure never breaks the triggering request):

| Variable      | Notes                                                              |
| ------------- | ------------------------------------------------------------------ |
| `SMTP_HOST`   | SMTP server host — when set, messages also go out by email         |
| `SMTP_PORT`   | default `587` (use `465` for implicit TLS)                         |
| `SMTP_USER` / `SMTP_PASS` | SMTP credentials (omit for no-auth relays)             |
| `SMTP_FROM`   | From header, e.g. `Sierra Leone SIS <no-reply@yourschool.sl>`      |
| `SMS_API_URL` | HTTP SMS gateway endpoint — when set, messages also go out by SMS  |
| `SMS_API_KEY` | Sent as `Authorization: Bearer <key>`                              |
| `SMS_SENDER_ID` | Sender name, default `SIS`                                       |

The SMS gateway integration is generic: it POSTs JSON `{to, message, sender}` to
`SMS_API_URL`, which matches most Sierra Leonean gateway providers (Africell,
Orange SL resellers) or an adapter you host yourself.

### HTTPS / reverse proxy (nginx)

The API serves the SPA and listens on plain HTTP; terminate TLS at the proxy:

```nginx
server {
    listen 443 ssl;
    server_name sis.yourschool.sl;
    ssl_certificate     /etc/letsencrypt/live/sis.yourschool.sl/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sis.yourschool.sl/privkey.pem;

    client_max_body_size 25m;   # library PDF uploads

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

The API trusts `X-Forwarded-Proto`, so rate limiting and cookie `secure` flags
keep working behind the proxy. For Caddy the equivalent is a two-liner:

```
sis.yourschool.sl {
    reverse_proxy 127.0.0.1:4000
    request_body { max_size 25MB }
}
```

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
- An expired SaaS subscription blocks school access the same way.
- Admin password resets and suspensions revoke all of the user's refresh sessions.
- Route-level code splitting keeps the initial web bundle small (~200 KB gzipped
  total for the shell; each page loads on demand).
