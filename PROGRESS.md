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

## Phase 7 — Sierra Leone structure, enrollment & teacher profiles (implemented & E2E-tested)
- ✅ Canonical 6+3+3 structure: **PS** Class 1–6, **JSS** JSS 1–3, **SSS** SSS 1–3
  (`apps/api/src/data/sierraLeone.ts`), exposed at `GET /api/academics/reference`
- ✅ Idempotent class seeding (`POST /api/academics/classes/seed`) creates missing
  standard classes, assigns the correct level, and wires the promotion chain;
  existing class names are never renamed
- ✅ Starter subject catalogue for PS / JSS / SSS based on the national curriculum
  and WAEC (BECE/WASSCE) subjects, with core-subject markers;
  `POST /api/academics/subjects/seed` adds missing subjects by code and links them
  to the classes of that level — safe to run repeatedly
- ✅ New "Subjects & Structure" page (admin/teacher) with per-level tabs, seed buttons
  and an explicit note to confirm against current MoE requirements
- ✅ Full enrollment workflow (`POST /api/students/enroll`): category + matching class
  validation, admission number, optional custom or generated student credentials,
  and a parent created **or linked** in the same transaction; a parent can be linked
  to any number of children
- ✅ Enrollment form in StudentsPage: 4 sections (category, student, account, parent),
  class options filtered by category, "New / Existing / None" parent modes, credentials
  shown once
- ✅ Parent dashboard student switcher: `GET /api/school/dashboard?studentId=…`
  returns a single child plus the full `allChildren` list; the UI defaults to the
  first child and refetches on selection (no-param response unchanged)
- ✅ Teacher profiles: `qualifications` column plus multiple `teacher_certificates`
  uploads (PDF/image, 5 MB each) with view/delete endpoints; create form and profile
  modal in UsersPage; qualifications shown in the staff list
- ✅ Fixed pre-existing `PATCH /academics/classes/:id` bug (referenced a non-existent
  `updated_at` column)
- ✅ E2E suite expanded from 20 → 23 tests (all passing)

## Phase 8 — Enrollment refinements, rooms & parent linking (implemented & E2E-tested)
- ✅ Migration 004 provisions all 12 standard classes automatically at school
  creation and for existing schools on restart — PS dropdown now always lists
  Class 1–6 (the previous demo school only had Class 4–6)
- ✅ `POST /academics/classes` is idempotent (re-using a standard class name no
  longer errors); the "Create missing classes" button remains for recovery
- ✅ Rooms model: PS/JSS classes have Room A and Room B; SSS streams
  Science / Commerce / Art each have Room A and Room B. Existing streams (A/B)
  are preserved. Minimum two rooms enforced on deletion; `POST /rooms/seed`
  and a Rooms summary on the Subjects & Structure page
- ✅ Enrollment form: gender limited to Female/Male; "Previous school" is a dropdown
  of schools with a LeoneSIS account plus "Other School…", which reveals a free-text
  field only when selected; class, SSS stream and room selectors; room recorded on
  the student and shown in the list/profile
- ✅ New parent accounts can be given a custom username and password both in the
  enrollment form and in the Parents page "New guardian" flow (blank = auto-generated)
- ✅ Parents page: "Link student" action attaches existing students to an existing
  parent (relationship selectable; already-linked children excluded)
- ✅ E2E suite expanded from 23 → 24 tests (all passing)

## Phase 9 — Curated sample dataset (implemented)
- ✅ `scripts/seed-demo.ts` rewritten to seed exactly nine named Sierra Leonean
  schools: Holy Trinity, Prince of Wales, Sierra Leone Grammar, Annie Walsh Memorial,
  Albert Academy, St. Joseph's, Providence International High, Koidu Girls and CKC
- ✅ Providence is the only school with Primary (Class 1–6); the other eight have
  JSS 1–3 and SSS 1–3 only. Expressed both in `education_level` (`jss_sss`, a new
  accepted value) and in the actual classes created per school
- ✅ Every sample school gets: admin, two teachers with qualifications, two parent
  accounts each linked to three children, six students with portal accounts and
  room assignments, published results, attendance, subjects, announcements,
  homework, a calendar event and a fee structure
- ✅ Seed flags: `--clean` removes non-sample schools (and their databases) before
  seeding; `--reset` rebuilds the entire sample set from scratch
- ✅ Dev database reset to exactly the nine sample schools; verified all nine appear
  in the login dropdown (raised its 8-item cap to 50), and verified logins, class
  levels, parent→child links and teacher qualifications on two representative schools
- ✅ Shared cross-school admin account for **Vamba Lolleh** (`vlolleh` / `password`,
  role `admin`) is created/verified in every school database on every seed run,
  including after `--reset`; the earlier typo account (`vllleh`) is removed.
  Verified login to all nine schools (9/9) and rejection of the old username
- ✅ README sample-school list and shared demo credentials updated

## Phase 10 — Messaging, attendance and header fixes (implemented & E2E-tested)
- ✅ "Sign out" is now a permanent button in the app header — no need to open
  the profile menu first
- ✅ Fixed the student "My Attendance" nav item (it previously had no route and
  bounced back to the login page): new protected `/my-attendance` page with
  present/absent/late summary and a full attendance-history table, using
  `GET /api/attendance/student/:id`
- ✅ Message attachments: new `message_attachments` table (migration 005),
  tenant-scoped `messages/` upload directory, up to 5 files of 10 MB per reply,
  participant-only download endpoint, attachment metadata in thread responses,
  and 📎 indicators in the conversation list. Empty text is allowed if a file
  is attached. Students can reply in both individual and group threads.
- ✅ Seed data now includes an individual teacher→student conversation and a
  class-wide group message in every school, so students have threads to reply to
- ✅ Removed the "starter catalogue / confirm against MoE" disclaimer from the
  Subjects & Structure page
- ✅ E2E suite expanded from 24 → 26 tests (attachment reply + download and
  participant isolation, student own-attendance history + cross-student denial)

## Phase 11 — Platform admin access and school management (implemented & E2E-tested)
- ✅ `vlolleh` / `password` (Vamba Lolleh) is bootstrapped as a **platform
  administrator** at API startup, so the credentials work on both the school
  login and `/platform-login`
- ✅ `PATCH /api/platform/schools/:code` lets platform admins edit school details
  (name, registration number, type, education level, region/district/chiefdom,
  address, phone, email, headteacher, branding colours, notes)
- ✅ `GET /api/platform/schools/:code/students` lists every student enrolled in
  a school, read live from that school's tenant database, with class/stream/room,
  status and portal username, plus name/admission search
- ✅ Platform console: school names are now clickable, opening a detail modal
  with **Details** (editable form) and **Students** tabs
- ✅ SSS sample students spread across Art / Commerce / Science streams
- ✅ E2E suite expanded from 26 → 28 tests (platform login for vlolleh, school
  edit + cross-database student listing)

## Phase 12 — Uniform demo passwords and platform password resets (implemented & E2E-tested)
- ✅ All student, teacher and parent accounts in every sample school use the
  password `password` (seed flag `ensureCommonPasswords()` reapplies it on every
  seed run). School admin accounts keep `Admin@2026!`
- ✅ `GET /api/platform/schools/:code/users` lists every account in a school,
  filterable by name/username/email and role
- ✅ `PATCH /api/platform/schools/:code/users/:userId/password` lets a platform
  admin reset any account's password (student, parent, teacher or school admin),
  revokes refresh tokens and writes a platform audit entry
- ✅ Platform console school modal gains a **Users** tab with search, role filter
  and a Reset password dialog
- ✅ E2E suite expanded from 28 → 29 tests (all four roles visible, student and
  school-admin password resets verified by logging in with the new credentials
  and rejecting the old one)

## Documentation
- ✅ README rewritten: corrected stale counts (25 pages, 26 routes, 29 tests,
  nine sample schools), added a screenshot gallery (`docs/screenshots`), an
  end-user role guide, a developer/API endpoint reference, seed-command and
  credential tables, and an honest Known limitations section
- ✅ Production notes updated (60 MB proxy body limit for multi-file attachments,
  uploads volume now includes certificates and message files)

## Rebrand — LeoneSIS
- ✅ Product name changed from NextSIS to **LeoneSIS** everywhere: page titles,
  login and platform headers, config `platform.name`, package name, docs and
  generated demo data/content
- ✅ New logo artwork supplied by the user: full transparent wordmark
  `leonesis-logo.png`, 512 px transparent emblem `leonesis-icon.png`, and
  `favicon.png`. Old NextSIS assets removed; all URLs cache-busted to `?v=3`
- ✅ Login brand side now displays the full supplied wordmark; card header and
  platform console use the emblem crop; both verified transparent on the dark
  canvas (no black box)
- ✅ Tagline updated to "Every Student. Every School. One System."
- ✅ All eight README screenshots recaptured with the new branding
- ⚙️ Infrastructure identifiers (`sis_school_*` databases, container names,
  `/api` paths, workspace package names) intentionally unchanged

## Login page — clear logo and motion
- ✅ Logo now sits in a frosted light plaque with a soft mint halo so the dark
  navy/green LeoneSIS wordmark is fully legible on the aurora canvas; enlarged
  to `w-72` / `xl:w-80`
- ✅ Mobile compact brand uses the transparent emblem on a light pill
- ✅ Animation set: drifting aurora glows, logo reveal + gentle float, pulsing
  halo, staggered headline/card/link entrances, and a shimmering palette hairline
- ✅ All motion respects `prefers-reduced-motion`; verified each keyframe is
  applied via computed styles and captured desktop/mobile screenshots
- ✅ README login screenshot recaptured

## Login page — light canvas
- ✅ Removed the white plaque behind the logo; the full LeoneSIS wordmark now
  sits directly on a light mint/white canvas where its navy/green artwork is
  naturally legible
- ✅ Recoloured the login palette for the light canvas: pastel mint / lavender /
  mango aurora glows, light grid, deep mint→purple→mango gradient on the payoff
  line, dark slate headline, white frosted form card with slate inputs
- ✅ All entrance/float/shimmer animations retained and verified via computed
  styles; mobile header uses the emblem unframed
- ✅ README login screenshot recaptured again

## Login palette — Mint 60% / Mango 30%
- ✅ Removed all purple from the login page: aurora glows are now a large mint,
  a medium mango and a small mint accent; the payoff line gradients
  mint → mango and the palette hairline runs mint 60% → mango 30%
- ✅ Digital aurora: the mint glow is visibly dominant on the left, mango warms
  the right; logo remains crisp on the light canvas
- ✅ Shared design-token comment updated; dashboard palette left unchanged (it
  still uses purple accents) — say the word to apply 60/30 there too
- ✅ README login screenshot recaptured

## Login palette — add Beige 10%
- ✅ Added beige `#F5F5DC` as the 10% accent: a warm base gradient in the
  bottom-right corner, a soft third aurora glow, and a short beige segment in
  the card's palette hairline
- ✅ Final login palette: Mint 60% · Mango 30% · Beige 10%; logo still crisp
- ✅ README login screenshot recaptured

## School crests, mint homepage and responsive layout
- ✅ Added six school crests from `/home/ubuntu/Documents/School Logos` into
  `scripts/school-logos/`; the seed script copies them into tenant uploads and
  sets each school's `logo_path`, so crests survive `--reset`
- ✅ Selected school's crest appears in the login dropdown and selected row; the
  emblem beside **Welcome back** is always the LeoneSIS logo
- ✅ Platform Administration login now shows the full LeoneSIS wordmark directly
  on a light mint/beige canvas (no white plaque), replacing the generic shield
  icon; verified at desktop and mobile widths
- ✅ Platform school registration accepts an optional logo upload: new
  `POST /platform/schools/:code/logo` stores the crest and sets `logo_path`, so
  it appears on the login page immediately. Logo field added to the registration
  form and E2E coverage for the upload + public serving (suite now 30 tests)
- ✅ Schools without a supplied crest use coloured initials in the selector and
  the LeoneSIS emblem in the card header
- ✅ Homepage canvas and header are now mint (`mint-50`); dashboard cards use a
  soft mint tint instead of white
- ✅ Responsive pass: tables scroll horizontally with a minimum width, form
  grids collapse to one column on small screens, sidebar caps at 86vw, main
  padding scales, stat cards stack on phones, login labels/cards fit 320 px
- ✅ Verified at 320 / 390 / 768 / 1024 / 1600 px; README updated with the crest
  table and a ninth screenshot; all screenshots recaptured

## Remaining / Known limitations (honest)
- ⬜ Three sample schools have no crest file; admins can upload one in Settings
- ⬜ The subject catalogue is a starter list — schools must confirm it against their
  current Ministry of Education curriculum; it is not an official MoE publication
- ⬜ Admission numbers still use an annual `COUNT(*)` sequence, so concurrent
  enrollments could theoretically collide
- ⬜ Certificate uploads are stored on local disk (not object storage)
- ⬜ Student photo upload (documents table exists; photo slot on profile)
- ⬜ Per-student invoice PDF/receipt printing (payment data is on screen only)
- ⬜ Online payments (Orange Money / Africell Money recorded manually, no gateway call)
- ⬜ Subscription usage enforcement (plan max_students/max_users stored but not enforced)
- ⬜ SMS gateway adapters are generic HTTP only (no per-provider templates)
- ⬜ Web E2E/browser tests (Playwright) — API E2E only at this stage
