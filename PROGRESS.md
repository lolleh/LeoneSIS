# Development Progress Checklist

Status legend: ✅ implemented & tested · 🟡 partially implemented · ⬜ not started

## Phase 1 — Foundation
- ✅ Monorepo (npm workspaces): `apps/api`, `apps/web`, `packages/shared`
- ✅ Dockerized PostgreSQL 16 (`docker-compose.yml`)
- ✅ Central platform DB schema: schools, platform users, audit logs, subscriptions
- ✅ School DB schema template: users, students, guardians, classes, streams, subjects,
  terms, attendance, results, grade boundaries, library, messaging, timetable,
  settings, fees, documents, audit logs
- ✅ Migration runner applied per-database (`_migrations` tracking)
- ✅ School provisioning service (code generation → CREATE DATABASE → migrate → seed)
- ✅ Environment config + `.env.example`
- ✅ Automated E2E test suite (15 tests, all passing)

## Phase 2 — Auth & Tenancy
- ✅ School selector login (searchable, remembers school)
- ✅ JWT access tokens with embedded school code; tenant resolved server-side only
- ✅ Refresh tokens (httpOnly cookie + rotation)
- ✅ Forgot/reset password (single-use 8-char codes)
- ✅ Platform-admin login (reserved `__platform__` tenant)
- ✅ RBAC middleware (admin / teacher / student / parent)
- ✅ Rate limiting + helmet security headers
- ✅ Suspended-school instant cutoff
- ✅ Tenant isolation E2E tests (cross-school token rejected)

## Phase 3 — Core SIS Modules
- ✅ Students: register (auto admission `YYYY/0001`), search/filter, detail view,
  CSV import, transfer & promote (bulk via promotion chain), guardian linking
- ✅ Parents/guardians: create, link children, portal account creation, strict
  own-children isolation (tested)
- ✅ Staff & users: create admin/teacher accounts, reset password, activate/deactivate,
  audit-log viewer
- ✅ Academics: years, terms (set current), classes + streams + promotion chain,
  subjects, teacher assignments
- ✅ Attendance: per-session roster, P/A/L/E marking, duplicate-safe upsert,
  absence notifications to guardians, class & daily reports
- ✅ Examinations: weighted definitions, score sheets (draft/submit), admin
  review (approve/reject), publish, report card with ranking + class average,
  editable grade boundaries, report comments
- ✅ Library: PDF upload + cover, category/subject/class targeting, in-browser
  PDF.js reader, download permission flag, tenant-scoped storage
- ✅ Messaging: 1:1 conversations, class broadcast (parents/students), unread counts
- ✅ Announcements: audience targeting (all/students/parents/teachers/class)
- ✅ Notifications: in-app bell with unread badge, mark-read
- ✅ Dashboards: admin (charts + alerts), teacher (assignments + pending attendance),
  student (attendance + grades + timetable), parent (per-child cards)
- ✅ Timetable: admin grid editor with teacher double-booking prevention
- ✅ Settings: branding colours, SL regional defaults, ranking/alert toggles

## Phase 4 — Frontend
- ✅ Design system (Card/Button/Modal/Table/Toast/Field + form helper)
- ✅ 15 role-aware pages, protected routes per role
- ✅ Recharts dashboards
- ✅ PDF.js viewer
- ✅ Printable report card (print CSS)
- ✅ TypeScript strict — `tsc --noEmit` clean, Vite production build clean

## Phase 5 — Ops & Docs
- ✅ README (setup, credentials, env vars, deployment, backups)
- ✅ Dockerfile (multi-stage: api build → web build → slim runtime serving SPA)
- ✅ docker-compose full-stack profile
- ✅ Demo seed script (idempotent)
- ✅ Production build verified: `dist` runs, serves SPA, deep links, migrations included
- ⬜ CI pipeline (GitHub Actions: typecheck + tests on push)
- ⬜ HTTPS/reverse-proxy docs (nginx/Caddy) for real hosting

## Remaining / Roadmap (not claimed complete)
- 🟡 Fees: DB schema + API tables exist; **no UI yet**
- ⬜ Homework/assignments module (schema exists; UI pending)
- ⬜ School calendar/holidays module
- ⬜ SMS/email delivery integration (notifications currently in-app only)
- ⬜ School logo upload (login page logo slot is a stub)
- ⬜ Bulk promotion UI (endpoint exists: `POST /students/promote`)
- ⬜ Analytics reports beyond dashboard (exam analysis per class/subject)
- ⬜ Code-splitting for the web bundle (current main chunk ~1.1 MB)
- ⬜ Session revocation on password change
- ⬜ Subscription/billing flows (tables exist, no flow)
