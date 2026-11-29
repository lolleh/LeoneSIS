/**
 * Express application assembly: security middleware, routes, error handling.
 */
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { config } from './config.js';
import authRoutes from './modules/auth.routes.js';
import platformRoutes from './modules/platform.routes.js';
import academicsRoutes from './modules/academics.routes.js';
import usersRoutes from './modules/users.routes.js';
import studentsRoutes from './modules/students.routes.js';
import parentsRoutes from './modules/parents.routes.js';
import attendanceRoutes from './modules/attendance.routes.js';
import examsRoutes from './modules/exams.routes.js';
import libraryRoutes from './modules/library.routes.js';
import commsRoutes from './modules/comms.routes.js';
import schoolRoutes from './modules/school.routes.js';
import feesRoutes from './modules/fees.routes.js';
import homeworkRoutes from './modules/homework.routes.js';

export function createApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin: config.isProd ? true : ['http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  // Global gentle rate limit (auth endpoints have their own stricter limiter)
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

  app.use('/api/auth', authRoutes);
  app.use('/api/platform', platformRoutes);
  app.use('/api/academics', academicsRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/students', studentsRoutes);
  app.use('/api/parents', parentsRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/exams', examsRoutes);
  app.use('/api/library', libraryRoutes);
  app.use('/api/comms', commsRoutes);
  app.use('/api/school', schoolRoutes);
  app.use('/api/fees', feesRoutes);
  app.use('/api/homework', homeworkRoutes);

  // Serve the built web app (single-container deployment).
  // WEB_DIST_DIR points at apps/web/dist; non-/api routes fall back to index.html
  // so client-side routing (React Router) works on deep links.
  if (config.webDistDir) {
    const dist = path.resolve(config.webDistDir);
    app.use(express.static(dist, { index: 'index.html' }));
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // Multer errors → clean 400s
  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message });
    }
    next(err);
  });

  // Central error handler — never leaks internals in production
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = Number(err?.status) || 500;
    if (status >= 500) console.error('[api] error:', err?.message, config.isProd ? '' : err?.stack ?? '');
    res.status(status).json({ error: status >= 500 && config.isProd ? 'Internal server error' : (err?.message ?? 'Error') });
  });

  return app;
}
