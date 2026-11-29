/**
 * Central application configuration (environment-driven).
 * All secrets and connection details come from environment variables —
 * never hard-code credentials in source.
 */
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

const env = process.env;
const uploadDir = env.UPLOAD_DIR ?? './data/uploads';

export const config = {
  env: env.NODE_ENV ?? 'development',
  port: Number(env.PORT ?? 4000),
  isProd: env.NODE_ENV === 'production',

  db: {
    host: env.POSTGRES_HOST ?? 'localhost',
    port: Number(env.POSTGRES_PORT ?? 5432),
    user: env.POSTGRES_USER ?? 'sis_app',
    password: env.POSTGRES_PASSWORD ?? 'sis_dev_password',
    sslMode: env.POSTGRES_SSLMODE ?? '',
    centralDb: env.CENTRAL_DB ?? 'sis_platform',
    schoolDbPrefix: env.SCHOOL_DB_PREFIX ?? 'sis_school_',
  },

  uploads: {
    dir: path.isAbsolute(uploadDir) ? uploadDir : path.resolve(repoRoot, uploadDir),
    maxImageBytes: 3 * 1024 * 1024, // 3 MB for logos / photos / covers
    maxPdfBytes: 30 * 1024 * 1024, // 30 MB for library PDFs
  },

  /** Optional: serve the built web app from the API (single-container deploys). */
  webDistDir: env.WEB_DIST_DIR ?? '',

  auth: {
    accessSecret: env.JWT_ACCESS_SECRET ?? 'dev-access-secret',
    refreshSecret: env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret',
    accessTtl: env.ACCESS_TOKEN_TTL ?? '30m',
    refreshTtlDays: Number(env.REFRESH_TOKEN_TTL_DAYS ?? 7),
    bcryptRounds: 10,
    // Client cookie names for refresh tokens (httpOnly, school-scoped app)
    refreshCookie: 'sis_refresh',
  },

  /** Public info shown on the login page */
  platform: {
    name: 'LeoneSIS',
    tagline: 'Every Student. Every School. One System.',
  },
} as const;

/** Connection string builder */
export function dbUrl(database: string): string {
  const { user, password, host, port } = config.db;
  const ssl = config.db.sslMode ? `?sslmode=${encodeURIComponent(config.db.sslMode)}` : '';
  return `postgres://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}${ssl}`;
}
