/**
 * School provisioning service.
 *
 * Registering a school:
 *   1. generates a unique school code
 *   2. creates a dedicated PostgreSQL database (CREATE DATABASE)
 *   3. applies all school migrations (schema template)
 *   4. creates the initial school administrator account
 *   5. seeds default school settings + default grade boundaries
 *   6. registers the school in the central platform database
 *
 * If any step fails the created database is dropped and the error propagates.
 */
import { Client } from 'pg';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config, dbUrl } from '../config.js';
import { central, applyMigrations } from './central.js';
import { tenantPool } from './tenant.js';

export interface RegisterSchoolInput {
  name: string;
  registrationNo?: string;
  schoolType?: string;
  educationLevel?: string;
  address?: string;
  chiefdom?: string;
  district?: string;
  region?: string;
  phone?: string;
  email?: string;
  headteacherName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  academicYear?: { name: string; startDate: string; endDate: string };
  admin: { username: string; password: string; fullName: string; email?: string; phone?: string };
}

const SL_REGIONS = ['western_area', 'northern', 'southern', 'eastern'];
const SCHOOL_TYPES = ['government', 'government_assisted', 'private', 'mission', 'community'];
const EDU_LEVELS = ['pre_primary', 'primary', 'jss', 'sss', 'jss_sss', 'combined'];

function generateCode(name: string): string {
  const letters = name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X');
  const rnd = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${letters}${rnd}`; // e.g. ATL7F2C
}

/** Create the physical database. Returns false if it already existed. */
async function createDatabase(dbName: string): Promise<boolean> {
  const admin = new Client({ connectionString: dbUrl('postgres') });
  try {
    await admin.connect();
    const { rows } = await admin.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
    if (rows.length) return false;
    // dbName is generated server-side from a validated code ([a-z0-9_]), safe to quote.
    await admin.query(`CREATE DATABASE "${dbName}"`);
    return true;
  } finally {
    await admin.end();
  }
}

async function dropDatabase(dbName: string): Promise<void> {
  const admin = new Client({ connectionString: dbUrl('postgres') });
  try {
    await admin.connect();
    await admin.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [dbName],
    );
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
  } finally {
    await admin.end();
  }
}

export async function registerSchool(input: RegisterSchoolInput): Promise<{ code: string; dbName: string; adminUsername: string }> {
  const errors: string[] = [];
  if (!input.name || input.name.trim().length < 3) errors.push('School name must be at least 3 characters');
  if (!input.admin?.username || input.admin.username.length < 4) errors.push('Admin username must be at least 4 characters');
  if (!input.admin?.password || input.admin.password.length < 8) errors.push('Admin password must be at least 8 characters');
  if (input.schoolType && !SCHOOL_TYPES.includes(input.schoolType)) errors.push('Invalid school type');
  if (input.educationLevel && !EDU_LEVELS.includes(input.educationLevel)) errors.push('Invalid education level');
  if (input.region && !SL_REGIONS.includes(input.region)) errors.push('Invalid region');
  if (errors.length) throw Object.assign(new Error(errors.join('; ')), { status: 400 });

  // Unique code + db name
  let code = generateCode(input.name);
  for (let i = 0; i < 5; i++) {
    const { rows } = await central.query('SELECT 1 FROM schools WHERE code = $1', [code]);
    if (!rows.length) break;
    code = generateCode(input.name);
  }
  const dbName = `${config.db.schoolDbPrefix}${code.toLowerCase()}`;
  const hash = await bcrypt.hash(input.admin.password, config.auth.bcryptRounds);

  let created = false;
  try {
    created = await createDatabase(dbName);
    if (!created) throw Object.assign(new Error('Derived school database name already exists'), { status: 409 });

    // Apply schema migrations to the fresh school database.
    const entry = await tenantPool(dbName);
    const client = await entry.pool.connect();
    let adminUserId: string | null = null;
    try {
      await applyMigrations(client, 'school');

      // Initial administrator account
      const res = await client.query(
        `INSERT INTO users (username, email, phone, password_hash, role, full_name, must_change_password)
         VALUES ($1,$2,$3,$4,'admin',$5,true) RETURNING id`,
        [input.admin.username, input.admin.email ?? null, input.admin.phone ?? null, hash, input.admin.fullName],
      );
      adminUserId = res.rows[0].id;

      // Default school settings
      const defaults: Record<string, unknown> = {
        school_name: input.name,
        country: 'Sierra Leone',
        currency: 'SLE',
        timezone: 'Africa/Freetown',
        language: 'en',
        primary_color: input.primaryColor ?? '#1d4ed8',
        secondary_color: input.secondaryColor ?? '#0ea5e9',
        enable_ranking: true,
        attendance_alerts: true,
        assessment_structure: { ca_weight: 40, exam_weight: 60 },
      };
      for (const [k, v] of Object.entries(defaults)) {
        await client.query('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING', [k, JSON.stringify(v)]);
      }

      // Default grade boundaries (WAEC-style, editable by the school)
      const grades: Array<[string, number, number, number, string]> = [
        ['A', 80, 100, 1, 'Excellent'],
        ['B', 70, 79.99, 2, 'Very Good'],
        ['C', 60, 69.99, 3, 'Good'],
        ['D', 50, 59.99, 4, 'Credit'],
        ['E', 40, 49.99, 5, 'Pass'],
        ['F', 0, 39.99, 6, 'Fail'],
      ];
      for (const [g, min, max, pts, remark] of grades) {
        await client.query(
          'INSERT INTO grade_boundaries (grade, min_pct, max_pct, points, remark, seq) VALUES ($1,$2,$3,$4,$5,$6)',
          [g, min, max, pts, remark, pts],
        );
      }

      // Initial academic year + terms
      const now = new Date();
      const ay = input.academicYear ?? {
        name: `${now.getFullYear()}/${now.getFullYear() + 1}`,
        startDate: `${now.getFullYear()}-09-01`,
        endDate: `${now.getFullYear() + 1}-07-31`,
      };
      const year = await client.query(
        `INSERT INTO academic_years (name, start_date, end_date, is_current) VALUES ($1,$2,$3,true) RETURNING id`,
        [ay.name, ay.startDate, ay.endDate],
      );
      const termDefaults = [
        ['Term 1', 1, ay.startDate],
      ] as Array<[string, number, string]>;
      for (let i = 0; i < 3; i++) {
        const [name, seq, start] = termDefaults[i] ?? [`Term ${i + 1}`, i + 1, ay.startDate];
        await client.query(
          `INSERT INTO terms (academic_year_id, name, seq, start_date, end_date, is_current) VALUES ($1,$2,$3,$4,$5,$6)`,
          [year.rows[0].id, name, seq, start, ay.endDate, i === 0],
        );
      }
    } finally {
      client.release();
    }

    // Register in central DB
    await central.query(
      `INSERT INTO schools (code, name, registration_no, school_type, education_level, address, chiefdom,
         district, region, phone, email, headteacher_name, primary_color, secondary_color, db_name, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'active')`,
      [
        code, input.name, input.registrationNo ?? null, input.schoolType ?? 'private',
        input.educationLevel ?? 'combined', input.address ?? null, input.chiefdom ?? null,
        input.district ?? null, input.region ?? null, input.phone ?? null, input.email ?? null,
        input.headteacherName ?? null, input.primaryColor ?? '#1d4ed8', input.secondaryColor ?? '#0ea5e9',
        dbName,
      ],
    );

    console.log(`[provision] school "${input.name}" -> db ${dbName} (code ${code})`);
    return { code, dbName, adminUsername: input.admin.username };
  } catch (err) {
    if (created) await dropDatabase(dbName).catch(() => undefined);
    throw err;
  }
}

/** Default subjects offered across Sierra Leonean schools (seeded on request). */
export async function seedDefaultSubjects(dbName: string): Promise<void> {
  const entry = await tenantPool(dbName);
  const subjects: Array<[string, string]> = [
    ['ENG', 'English Language'], ['MTH', 'Mathematics'], ['SCI', 'Integrated Science'],
    ['SOS', 'Social Studies'], ['PHY', 'Physics'], ['CHE', 'Chemistry'], ['BIO', 'Biology'],
    ['AGR', 'Agricultural Science'], ['BUS', 'Business Studies'], ['COM', 'Computer Science'],
    ['FRE', 'French'], ['LIT', 'Literature-in-English'], ['GEO', 'Geography'], ['HIS', 'History'],
    ['PHE', 'Physical & Health Education'], ['REL', 'Religious & Moral Education'],
    ['FAT', 'Food and Nutrition'], ['QUR', 'Islamic Studies'], ['BIB', 'Christian Religious Studies'],
    ['LNG', 'Krio / Local Language'],
  ];
  for (const [code, name] of subjects) {
    await entry.query('INSERT INTO subjects (code, name) VALUES ($1,$2) ON CONFLICT (code) DO NOTHING', [code, name]);
  }
}
