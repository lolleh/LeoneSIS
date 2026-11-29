# LeoneSIS — Multi-School Student Information System

A production-ready, multi-tenant **Student Information System** for schools in Sierra
Leone. Every school gets its **own dedicated PostgreSQL database**, under one central
platform for registration and oversight. LeoneSIS covers the full school day: enrolment,
attendance, examinations and report cards, fees, homework, a PDF library, timetables,
messaging and announcements.

Built for Sierra Leone by default: `Africa/Freetown` timezone, `SLE` currency,
NPSE / BECE / WASSCE exam types, national districts and regions, WAEC-style grading,
and the 6+3+3 school structure — Primary (Class 1–6), Junior Secondary (JSS 1–3) and
Senior Secondary (SSS 1–3).

---

## Screenshots

| School login | Platform console |
| --- | --- |
| <img src="docs/screenshots/01-login.png" alt="LeoneSIS login page" width="420"> | <img src="docs/screenshots/08-platform-console.png" alt="Platform console" width="420"> |

| Admin dashboard | Parent dashboard (child switcher) |
| --- | --- |
| <img src="docs/screenshots/02-dashboard-admin.png" alt="Admin dashboard" width="420"> | <img src="docs/screenshots/03-dashboard-parent.png" alt="Parent dashboard" width="420"> |

| Student enrolment | Subjects & school structure |
| --- | --- |
| <img src="docs/screenshots/04-enrollment.png" alt="Enrolment form" width="420"> | <img src="docs/screenshots/05-subjects.png" alt="Subjects page" width="420"> |

| Messaging (student) | My Attendance |
| --- | --- |
| <img src="docs/screenshots/06-messages.png" alt="Messages" width="420"> | <img src="docs/screenshots/07-my-attendance.png" alt="My Attendance" width="420"> |

---

## Features

- **Platform console** — register and provision schools, edit school details, browse every
  enrolled student and every account, reset any password, suspend/reactivate schools,
  manage subscriptions, view audit logs
- **Students** — enrolment into PS / JSS / SSS with automatic admission numbers
  (`YYYY/0001`), student and parent portal accounts created in the same workflow,
  multi-child parent linking, room assignment, CSV import, transfer/promotion, profiles
- **Staff & users** — admin/teacher accounts, qualifications, certificate uploads
  (PDF/image), password resets, activation states, audit trail
- **Academics** — years, terms, classes, streams, subjects, teacher assignments and
  promotion chains
- **School structure** — canonical Sierra Leone 6+3+3 classes and a PS/JSS/SSS subject
  catalogue; both seed idempotently from the **Subjects & Structure** page
- **Rooms** — PS/JSS classes have Room A and Room B; each SSS stream (Science, Commerce,
  Art) has its own two rooms
- **Parent portal** — switch between linked children to view one child at a time; link
  existing students to existing parents from the Parents page
- **Attendance** — per-session roster marking, duplicate-safe upserts, automatic absence
  notifications, per-class reports, and a personal "My Attendance" view for students
- **Examinations** — weighted assessment definitions, draft → submit → approve → publish
  workflow, report cards with ranking, editable WAEC-style grade boundaries
- **Library** — PDF upload (30 MB max), in-browser PDF.js reader, download permissions,
  tenant-scoped storage
- **Messaging** — individual and group conversations, class broadcasts, replies from any
  participant, up to 5 file attachments (10 MB each) with participant-only downloads,
  announcements and in-app notifications
- **Fees** — fee structures, term invoices, payment recording (cash / Orange Money /
  Afrimoney / bank / cheque), collection summaries, parent and student views
- **Homework** — teacher posts scoped to assigned classes with due dates; students and
  parents see their own
- **School calendar** — holidays, exams, meetings and deadlines with a year-grouped view
- **Analytics** — per-class ranking and per-subject performance over approved results
- **Branding** — each school can have its own crest, shown in the login dropdown
  whenever that school is selected; upload one while registering a school or later
  from Settings. Six sample schools ship with crests in `scripts/school-logos/`.
  The LeoneSIS wordmark appears on both login pages with no backing panel.
- **Subscriptions** — trial / active / expired lifecycles; expiry blocks access instantly
- **Timetable** — weekly grid with teacher double-booking prevention
- **Responsive** — layouts adapt from 320 px phones through tablets to wide desktops;
  tables scroll horizontally, form grids collapse and dashboard stat cards stack

---

## Quick start (development)

Prerequisites: **Node 20+**, **Docker**.

```bash
npm install                 # 1. install dependencies
npm run db:up               # 2. start PostgreSQL (sis_app / sis_dev_password)
cp .env.example .env        # 3. environment (defaults work locally)
npm run dev:api             # 4. API → http://localhost:4000
npm run dev:web             # 5. web → http://localhost:5173 (proxies /api)
npm run seed:demo           # 6. seed the nine sample schools
```

Open <http://localhost:5173>.

### Seed commands

| Command | Effect |
| --- | --- |
| `npm run seed:demo` | Add any missing sample schools; refresh demo passwords and the shared accounts |
| `npm run seed:demo -- --clean` | Delete **non-sample** schools and their databases first (useful after running E2E tests) |
| `npm run seed:demo -- --reset` | Wipe **all** schools and rebuild the nine sample schools from scratch |

> School codes are generated randomly on each `--reset`, so they change. Select a school
> by **name** on the login page; the credentials below are the same everywhere.

### Sample schools

| School | Sections | Crest |
| --- | --- | --- |
| Holy Trinity Secondary School | JSS + SSS | ✅ |
| Prince of Wales Secondary School | JSS + SSS | — |
| Sierra Leone Grammar School | JSS + SSS | ✅ |
| Annie Walsh Memorial School | JSS + SSS | ✅ |
| Albert Academy | JSS + SSS | ✅ |
| St. Joseph's Secondary School | JSS + SSS | — |
| **Providence International High School** | **Primary + JSS + SSS** | — |
| Koidu Girls Secondary School | JSS + SSS | ✅ |
| Christ the King College (CKC) | JSS + SSS | ✅ |

The six available crests live in `scripts/school-logos/` and are applied to each school
by `npm run seed:demo`, so they survive a `--reset`. On the login page they appear in
the school selector; the emblem beside **Welcome back** is always the LeoneSIS logo.

Schools without a supplied crest fall back to their coloured initials badge in the
selector and the LeoneSIS emblem in the card header. An administrator can also upload
a different crest at any time from **Settings → School logo**.

Every school has an admin, two qualified teachers, two parents (each linked to three
children), six students with portal accounts, subjects, rooms, results, attendance,
conversations, homework, announcements, a calendar event and a fee structure.

### Demo credentials

**School login** (`http://localhost:5173/`) — select a school first:

| Role | Username | Password |
| --- | --- | --- |
| School admin | `admin` | `Admin@2026!` |
| Teacher | `teacher1`, `teacher2` | `password` |
| Student | `student1` … `student6` | `password` |
| Parent | `parent1`, `parent2` | `password` |

**Platform console** (`http://localhost:5173/platform-login`):

| Account | Username | Password |
| --- | --- | --- |
| Vamba Lolleh (platform + school admin) | `vlolleh` | `password` |
| First bootstrap admin | `platform_admin` | printed in the API log on first boot |

`vlolleh` is created in every school database *and* in the central platform store, so
the same credentials work on both login pages.

---

## Using LeoneSIS (role guide)

### School administrator

1. Sign in at `/` with `admin` / `Admin@2026!`.
2. **Enrol a student** — Students → **Enrol Student**: choose PS/JSS/SSS, then the class,
   stream (SSS) and room; enter student details; create the student login (custom or
   auto-generated); then choose **New parent** (with optional custom credentials),
   **Existing parent**, or **No parent**. Credentials are shown once — copy them.
3. **Set up the school** — Subjects & Structure creates missing standard classes,
   SSS streams, rooms and catalogue subjects idempotently.
4. **Manage staff** — Staff & Users creates teachers with qualifications and certificate
   uploads, resets passwords and controls activation.
5. **Run academics** — Academics configures terms, classes, subjects and teacher
   assignments; Examinations defines assessments and approves/publishes results;
   Analytics and Reports show performance.
6. **Communicate** — Messages starts individual or class conversations; Announcements
   targets audiences; Calendar and Homework publish dates and tasks.

### Teacher

- Mark attendance from the class roster, enter and submit exam scores, post homework,
  view your timetable and assignments, and reply to messages — including file
  attachments. Teachers only see classes assigned to them.

### Student

- Dashboard summarises attendance, grades, announcements and timetable.
- **My Attendance** shows a personal summary and full history.
- My Results, My Fees, Homework, Library and Timetable cover the rest of the day.
- In **Messages**, open an individual or group thread and reply — you can attach up
  to five files from your device.

### Parent

- Dashboard shows a **Viewing child** switcher: choose one child at a time to see their
  attendance and grades.
- My Children, School Fees, Homework, Library and Messages are all child-scoped.
- A parent linked to several children sees all of them in the switcher.

### Platform administrator

1. Sign in at `/platform-login` with `vlolleh` / `password`.
2. Register a school — its database is created, migrated and seeded automatically.
   Tick **School logo** in the form to upload a crest while registering.
3. **Click a school name** to open its detail panel:
   - **Details** — edit name, type, education level, location, contact details,
     headteacher, branding colours and internal notes.
   - **Students** — searchable list of every enrolled student with class/stream/room.
   - **Users** — every account in that school (admin, teacher, student, parent), with
     role/status filtering and **Reset password** for any of them.
4. Suspend/reactivate a school, change subscription status and plan, and review the
   platform audit log.

---

## Developer reference

### Repository layout

| Path | Purpose |
| --- | --- |
| `apps/api` | Express 4 + TypeScript API; `src/modules/*.routes.ts` per domain, raw parameterized SQL |
| `apps/web` | React 18 + Vite + Tailwind 4 SPA (25 pages, 26 routes, lazy-loaded) |
| `packages/shared` | Shared workspace placeholder |
| `apps/api/src/db/migrations/{central,school}` | Plain SQL migrations tracked in `_migrations` |
| `scripts/seed-demo.ts` | Seeds the nine sample schools and shared demo accounts |
| `apps/api/test/api.test.mjs` | 30 end-to-end API tests |
| `docs/screenshots` | Images used in this README |

### Architecture

```
Browser (React SPA) ──HTTPS──▶ API (Express + TS) ──▶ central DB  sis_platform
                                  │  JWT auth, RBAC, uploads
                                  ├──▶ school DB  sis_school_xxxx
                                  └──▶ school DB  sis_school_yyyy …
```

- **Tenancy** — database-per-school. The school is resolved server-side from the signed
  JWT and re-validated against the central `schools` table on every request; client
  input never selects a database.
- **Auth** — access token (30 m) plus rotating refresh token (7 d, httpOnly cookie).
  Roles: `admin`, `teacher`, `student`, `parent`; platform admins use
  school code `__platform__` against the central `platform_users` table.
- **Migrations** — applied lazily per school database on first use, and eagerly at
  provisioning. Current school migrations: `001_init`, `002_homework_calendar`,
  `003_enrollment_teachers`, `004_structure_rooms`, `005_message_attachments`.
- **Uploads** — stored under `<UPLOAD_DIR>/<schoolCode>/…` with only bare filenames in
  the database; served through authenticated, tenant-scoped download routes.

### API endpoints

All endpoints are prefixed with `/api`. Except the three marked **public**, every route
requires `Authorization: Bearer <accessToken>`. Platform routes additionally require a
platform-admin token.

**Auth** — *public*

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/auth/schools` | Active schools for the login dropdown |
| GET | `/auth/branding` | Platform name and tagline |
| GET | `/auth/logo/:code` | Public school logo |
| POST | `/auth/login` | School-scoped login |
| POST | `/auth/refresh` | Rotate tokens |
| POST | `/auth/forgot-password`, `/auth/reset-password` | Password reset flow |
| GET | `/auth/me` | Session, school and linked student/guardian |
| POST | `/auth/logout` | Revoke refresh token |

**Students & parents**

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | `/students` | List / register students |
| POST | `/students/enroll` | Full PS/JSS/SSS enrolment with accounts and guardian linking |
| POST | `/students/import` | CSV import |
| GET, PATCH | `/students/:id` | Student profile |
| POST | `/students/:id/move`, `/students/promote` | Transfer / promotion |
| POST, DELETE | `/students/:id/guardians` | Link or unlink a parent |
| GET, POST, PATCH | `/parents` | Guardians and portal accounts |
| POST | `/parents/:id/account` | Create a parent portal account |
| GET | `/parents/children` | Children of the logged-in parent |

**Academics & school**

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | `/academics/academic-years`, `/academics/terms` | Academic calendar |
| GET, POST, PATCH | `/academics/classes` | Classes (POST is idempotent) |
| POST | `/academics/classes/seed`, `/academics/subjects/seed` | Idempotent structure seeding |
| GET | `/academics/reference` | Canonical classes, subjects, streams, rooms |
| GET, POST | `/academics/rooms`, `/academics/subjects` | Rooms and subjects |
| POST | `/academics/rooms/seed` | Ensure minimum two rooms |
| GET, POST, DELETE | `/academics/class-subjects`, `/academics/assignments` | Subject/teacher assignment |
| GET, POST, DELETE | `/school/timetable`, `/school/calendar` | Timetable and calendar |
| GET, PUT | `/school/settings` | School configuration |
| POST, DELETE | `/school/logo` | Branding |
| GET | `/school/dashboard` | Role-specific dashboard (`?studentId=` for parents) |

**Learning & records**

| Module | Endpoints |
| --- | --- |
| Attendance | `GET/POST /attendance`, `GET /attendance/roster`, `GET /attendance/reports/class`, `/attendance/reports/daily`, `GET /attendance/student/:id` |
| Examinations | `GET/POST/DELETE /exams/definitions`, `GET/POST /exams/entries`, `GET /exams/sheets/:id`, `POST /exams/definitions/:id/approve`, `/publish`, `GET /exams/report-card/:id`, `GET /exams/class-summary/:id`, `/subject-summary/:id` |
| Fees | `GET/POST /fees/fee-structures`, `POST /fees/invoices/generate`, `GET /fees/invoices`, `POST /fees/invoices/:id/payments`, `GET /fees/summary`, `GET /fees/my` |
| Homework | `GET/POST /homework`, `DELETE /homework/:id` |
| Library | `GET/POST /library`, `GET /library/:id/file`, `/download`, `DELETE /library/:id` |
| Messaging | `GET /comms/contacts`, `POST /comms/conversations`, `POST /comms/class-message`, `GET /comms/conversations`, `GET /comms/conversations/:id`, `POST /comms/conversations/:id/messages` (multipart attachments), `GET /comms/attachments/:id/file`, `GET/POST /comms/announcements`, `GET /comms/notifications`, `POST /comms/notifications/read` |
| Users | `GET/POST /users`, `GET /users/teachers`, `PATCH/DELETE /users/:id`, `GET /users/audit-logs`, `GET /users/:id/profile`, `POST /users/:id/certificates`, `GET /users/:id/certificates/:certId/file` |

**Platform** *(platform admin only)*

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/platform/login` | Platform login |
| GET | `/platform/dashboard` | Cross-school totals |
| GET, POST | `/platform/schools` | List / register schools |
| POST | `/platform/schools/:code/logo` | Upload a school crest (multipart `logo`) |
| GET, PATCH | `/platform/schools/:code` | School detail / edit details |
| GET | `/platform/schools/:code/students` | All students in a school |
| GET | `/platform/schools/:code/users` | All accounts in a school |
| PATCH | `/platform/schools/:code/users/:userId/password` | Reset any user's password |
| PATCH | `/platform/schools/:code/status` | Suspend / reactivate |
| GET, PATCH | `/platform/schools/:code/subscription` | Subscription lifecycle |
| POST | `/platform/plans` | Subscription plans |
| GET | `/platform/audit-logs` | Platform audit trail |

### Tests

```bash
PLATFORM_PASS='<platform-admin-password>' npm test
# or the explicit form:
PLATFORM_PASS='<password>' node --test apps/api/test/api.test.mjs
```

30 end-to-end tests cover provisioning, school-scoped authentication, RBAC, tenant
isolation, duplicate attendance protection, the exam approval workflow, parent/child
isolation, messaging with attachments, library streaming, instant suspension cutoff,
fees, homework, calendar, subscription expiry, public logo serving, the 6+3+3 structure
and catalogue seeding, enrolment with multi-child parents, teacher certificates,
student attendance history, platform school editing and platform password resets.

> The suite creates temporary schools. After running it, use
> `npm run seed:demo -- --clean` to restore the nine-school demo list.

### Environment variables

| Variable | Default | Notes |
| --- | --- | --- |
| `POSTGRES_HOST` / `POSTGRES_PORT` | `localhost:5432` | |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` | `sis_app` / `sis_dev_password` | change in production |
| `CENTRAL_DB` | `sis_platform` | central platform database |
| `SCHOOL_DB_PREFIX` | `sis_school_` | prefix for per-school databases |
| `PORT` | `4000` | API port |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | dev defaults | **required** in production |
| `ACCESS_TOKEN_TTL` | `30m` | |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | |
| `UPLOAD_DIR` | `./data/uploads` | uploads — mount a volume in production |
| `WEB_DIST_DIR` | unset | serve the built SPA from the API |

---

## Cloudflare deployment (this branch)

This branch is an orphan branch: it shares no commit history with `master` and is
deployed independently. It runs the SPA as Workers static assets, the Express API in a
Cloudflare Container, uploads on R2 (mounted with FUSE), and an external PostgreSQL.

Prerequisites: Workers Paid plan, Docker running locally for `wrangler deploy`, an R2
bucket plus an R2 API token scoped to it, and a PostgreSQL server whose role may run
`CREATE DATABASE`, `DROP DATABASE` and `pg_terminate_backend` (the app provisions one
database per school at runtime). Cloudflare D1 is not used.

1. Edit `wrangler.jsonc`: set `name`, `POSTGRES_HOST`, `POSTGRES_USER`,
   `POSTGRES_SSLMODE` (`require` for managed Postgres), `CENTRAL_DB`,
   `R2_BUCKET_NAME` and `R2_ACCOUNT_ID`.
2. Set secrets (never commit them):
   `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
   `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`.
3. In **Workers → leonesis → Settings → Builds**, set Root directory / Path to `/`,
   Build command to `npm run build`, Deploy command to
   `npx wrangler deploy --config wrangler.jsonc`, and Preview command to
   `npx wrangler preview --config wrangler.jsonc`. The explicit `--config` is
   required: bare `npx wrangler deploy` fails at the workspace root. Do not use
   `wrangler versions upload` for previews: it does not update container images.
4. For a local deploy, run `npm install && npm run deploy:cf`.
5. Open the printed Workers URL, sign in at `/platform-login` with the bootstrap
   credentials from the container logs, then register a school.

`npm run dev:cf` runs the same stack locally. Container disks are ephemeral: logos,
library PDFs, messages and certificates persist only through the R2 mount. R2 is object
storage, so metadata operations and small random reads are slower than local disk.

---

## Production deployment (Docker)

```bash
# .env must set strong secrets
JWT_ACCESS_SECRET=<64 random chars>
JWT_REFRESH_SECRET=<64 random chars>

docker compose --profile full up -d --build
# → http://localhost:4000  (the API serves the built React app)
```

The stack starts empty: open `/platform-login`, sign in with the platform admin
(bootstrap credentials are printed to the API log on first boot) and register the first
school — its database is created and migrated automatically.

### Notifications (email / SMS)

In-app notifications are always written. External delivery activates when the matching
variables are set and is best-effort — a delivery failure never breaks the request.

| Variable | Notes |
| --- | --- |
| `SMTP_HOST` | SMTP host — enables email delivery |
| `SMTP_PORT` | default `587` (`465` for implicit TLS) |
| `SMTP_USER` / `SMTP_PASS` | omit for no-auth relays |
| `SMTP_FROM` | e.g. `Sierra Leone SIS <no-reply@yourschool.sl>` |
| `SMS_API_URL` | HTTP gateway endpoint — enables SMS delivery |
| `SMS_API_KEY` | sent as `Authorization: Bearer <key>` |
| `SMS_SENDER_ID` | default `SIS` |

The gateway is generic: it POSTs `{to, message, sender}` to `SMS_API_URL`, which suits
most Sierra Leonean providers (Africell, Orange SL resellers) or your own adapter.

### HTTPS / reverse proxy (nginx)

The API serves the SPA over plain HTTP; terminate TLS at the proxy:

```nginx
server {
    listen 443 ssl;
    server_name sis.yourschool.sl;
    ssl_certificate     /etc/letsencrypt/live/sis.yourschool.sl/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sis.yourschool.sl/privkey.pem;

    client_max_body_size 60m;   # library PDFs and multiple message attachments

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

The API trusts `X-Forwarded-Proto`, so rate limiting and cookie `secure` flags keep
working behind the proxy. Caddy equivalent:

```
sis.yourschool.sl {
    reverse_proxy 127.0.0.1:4000
    request_body { max_size 60MB }
}
```

### Backups

Each school database is an ordinary PostgreSQL database:

```bash
for db in $(psql -U sis_app -d sis_platform -tAc \
  "SELECT datname FROM pg_database WHERE datname LIKE 'sis_school_%'"); do
  pg_dump -U sis_app "$db" | gzip > "/backups/$(date +%F)_${db}.sql.gz"
done
pg_dump -U sis_app sis_platform | gzip > "/backups/$(date +%F)_sis_platform.sql.gz"
```

Also back up `data/uploads` — it holds library PDFs, logos, teacher certificates and
message attachments.

---

## Security notes

- Refresh tokens are httpOnly cookies scoped to `/api/auth` plus a rotating body copy.
- Password reset uses single-use codes with short expiry.
- Rate limiting on auth endpoints; helmet security headers; parameterized SQL everywhere.
- Tenant resolution never trusts client input: the school is embedded in the signed JWT
  and re-validated against the central database on every request.
- Suspended schools and expired subscriptions are cut off on the next request.
- Admin password resets and suspensions revoke all of the user's refresh sessions.
- Platform password resets revoke refresh sessions and write a platform audit entry.
- Route-level code splitting keeps the initial web bundle small; pages load on demand.

## Known limitations

- The subject catalogue is a starter list based on the national curriculum and WAEC
  subjects; confirm it against your school's current Ministry of Education requirements.
- Admission numbers use an annual `COUNT(*)` sequence, so concurrent registrations could
  theoretically collide.
- Certificates and attachments are stored on local disk, not object storage.
- Online payment gateways are not integrated; payments are recorded manually.
- Subscription plan limits (`max_students`, `max_users`) are stored but not enforced.
- Browser-level E2E tests are not included; the automated suite is API-level.
