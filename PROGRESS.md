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
- ✅ Automated E2E test suite (20 tests, all passing)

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
- ✅ 22 role-aware pages, protected routes per role
- ✅ Recharts dashboards + analytics charts
- ✅ PDF.js viewer
- ✅ Printable report card (print CSS)
- ✅ Route-level code splitting (React.lazy) — page chunks, main bundle ~209 KB
- ✅ TypeScript strict — `tsc --noEmit` clean, Vite production build clean

## Phase 5 — Ops & Docs
- ✅ README (setup, credentials, env vars, deployment, backups, nginx/Caddy TLS,
  SMTP/SMS notification env vars)
- ✅ Dockerfile (multi-stage: api build → web build → slim runtime serving SPA)
- ✅ docker-compose full-stack profile
- ✅ Demo seed script (idempotent) incl. fees, homework and calendar data
- ✅ Production build verified: `dist` runs, serves SPA, deep links, migrations included
- ✅ CI pipeline (GitHub Actions: Postgres service, typecheck + build both apps,
  E2E test suite, API log artifact on failure)
- ✅ HTTPS/reverse-proxy docs (nginx + Caddy)

## Phase 6 — Extended modules (implemented & E2E-tested)
- ✅ Fees: structures (school-wide or per class), term invoice generation,
  payment recording (cash/Orange Money/Afrimoney/bank/cheque), collection
  summary, parent/student "my fees" view, teacher RBAC block (tested)
- ✅ Homework: teacher-scoped posting to assigned classes with due dates,
  student/parent views, notifications to student portal accounts (tested)
- ✅ School calendar: holiday/exam/meeting/event/deadline curation by admin,
  year-grouped read view for all roles (tested)
- ✅ School logo upload (admin), public fetch by school code for the login page
  and sidebar; removal supported (tested)
- ✅ Subscription lifecycle: platform admin sets trial/active/expired per school;
  expired blocks access instantly via auth middleware; reactivation restores
  (tested); plans table + plan assignment; subscription column in platform table
- ✅ Notifications: external email (SMTP via nodemailer) + SMS (generic HTTP
  gateway) delivery layered on in-app notifications, best-effort, env-configured
- ✅ Session revocation: admin password reset or suspension revokes refresh tokens
- ✅ Bulk class promotion UI (uses `POST /students/promote`)

## Remaining / Known limitations (honest)
- ⬜ Student photo upload (documents table exists; photo slot on profile)
- ⬜ Per-student invoice PDF/receipt printing (payment data is on screen only)
- ⬜ Online payments (Orange Money / Africell Money recorded manually, no gateway call)
- ⬜ Subscription usage enforcement (plan max_students/max_users stored but not enforced)
- ⬜ SMS gateway adapters are generic HTTP only (no per-provider templates)
- ⬜ Web E2E/browser tests (Playwright) — API E2E only at this stage
