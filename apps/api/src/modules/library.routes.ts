/**
 * Digital school library: PDF upload (admin/teachers), browsing/search/filter,
 * secure streaming download scoped to the tenant, and document metadata.
 * Files live under uploads/<schoolCode>/... — never shared across schools.
 */
import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { config } from '../config.js';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, notFound, forbidden, parseBody, audit, parseIntParam } from '../utils/http.js';

const router = Router();
router.use(authenticate);

function schoolDir(schoolCode: string): string {
  const dir = path.join(config.uploads.dir, schoolCode, 'library');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, _file, cb) => {
      const auth = (req as any).auth as AuthedRequest['auth'] | undefined;
      if (!auth) return cb(new Error('unauthenticated'), '');
      cb(null, schoolDir(auth.schoolCode));
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: { fileSize: config.uploads.maxPdfBytes },
});

// ── Upload a resource (PDF + optional cover) ───────────────────────────────
router.post('/', requireRole('admin', 'teacher'), upload.fields([
  { name: 'pdf', maxCount: 1 },
  { name: 'cover', maxCount: 1 },
]), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const files = (req as any).files as Record<string, Express.Multer.File[]> | undefined;
  const pdf = files?.pdf?.[0];
  const cover = files?.cover?.[0];
  if (!pdf) throw bad('A PDF file is required');
  if (path.extname(pdf.originalname).toLowerCase() !== '.pdf') throw bad('Only PDF files are allowed');
  if (cover && !['.jpg', '.jpeg', '.png', '.webp'].includes(path.extname(cover.originalname).toLowerCase())) {
    throw bad('Cover must be an image');
  }
  const body = parseBody(z.object({
    title: z.string().min(2).max(160),
    author: z.string().max(120).optional(),
    category: z.enum(['textbook', 'past_paper', 'revision', 'study_guide', 'reading', 'waec_syllabus', 'bece_syllabus']).default('textbook'),
    subjectId: z.string().uuid().optional(),
    classId: z.string().uuid().optional(),
    description: z.string().max(1000).optional(),
    allowDownload: z.enum(['true', 'false']).optional(),
  }), req.body);

  const { rows } = await auth.q(
    `INSERT INTO library_resources (title, author, category, subject_id, class_id, description, file_path, cover_path, file_size, allow_download, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [body.title, body.author ?? null, body.category, body.subjectId ?? null, body.classId ?? null,
     body.description ?? null, pdf.filename, cover?.filename ?? null,
     pdf.size, body.allowDownload !== 'false', auth.userId],
  );
  await audit(auth.q, auth.userId, 'library_uploaded', 'library_resource', rows[0].id, { title: body.title, size: pdf.size }, req.ip);
  res.status(201).json({ resource: rows[0] });
}));

// ── Browse / search / filter ───────────────────────────────────────────────
router.get('/', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const q = String(req.query.q ?? '').trim();
  const subjectId = req.query.subjectId ? String(req.query.subjectId) : null;
  const classId = req.query.classId ? String(req.query.classId) : null;
  const category = String(req.query.category ?? '');
  const limit = parseIntParam(req.query.limit, 'limit', 50, 200);

  // Students see resources for their class + general ones; parents likewise
  let classScope = '';
  const params: unknown[] = [q, subjectId, classId, category, limit];
  if (auth.role === 'student') {
    params.push(auth.userId);
    classScope = `AND ($6::uuid IS NULL OR r.class_id IS NULL OR r.class_id = COALESCE((SELECT class_id FROM students WHERE user_id = $6), '00000000-0000-0000-0000-000000000000'::uuid))`;
  }
  const { rows } = await auth.q(
    `SELECT r.id, r.title, r.author, r.category, r.description, r.cover_path, r.file_size,
            r.allow_download, r.created_at, s.name AS subject_name, c.name AS class_name,
            u.full_name AS uploaded_by_name
     FROM library_resources r
     LEFT JOIN subjects s ON s.id = r.subject_id
     LEFT JOIN classes c ON c.id = r.class_id
     LEFT JOIN users u ON u.id = r.uploaded_by
     WHERE ($1 = '' OR r.title ILIKE '%' || $1 || '%' OR r.author ILIKE '%' || $1 || '%' OR r.description ILIKE '%' || $1 || '%')
       AND ($2::uuid IS NULL OR r.subject_id = $2)
       AND ($3::uuid IS NULL OR r.class_id = $3)
       AND ($4 = '' OR r.category = $4)
       ${classScope}
     ORDER BY r.created_at DESC LIMIT $5`,
    params,
  );
  res.json({ resources: rows });
}));

// ── Serve PDF for in-app viewer (PDF.js) ───────────────────────────────────
router.get('/:id/file', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`SELECT * FROM library_resources WHERE id = $1`, [req.params.id]);
  const r = rows[0];
  if (!r) throw notFound('Resource not found');
  const filePath = path.join(config.uploads.dir, auth.schoolCode, 'library', path.basename(r.file_path));
  if (!fs.existsSync(filePath)) throw notFound('File missing');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(path.basename(r.file_path))}"`);
  fs.createReadStream(filePath).pipe(res);
}));

// ── Download (respects allow_download) ────────────────────────────────────
router.get('/:id/download', ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`SELECT * FROM library_resources WHERE id = $1`, [req.params.id]);
  const r = rows[0];
  if (!r) throw notFound('Resource not found');
  if (!r.allow_download) throw forbidden('Downloads are disabled for this resource');
  const filePath = path.join(config.uploads.dir, auth.schoolCode, 'library', path.basename(r.file_path));
  if (!fs.existsSync(filePath)) throw notFound('File missing');
  res.download(filePath, `${r.title.replace(/[^\w .-]/g, '_')}.pdf`);
}));

// ── Delete (admin) ────────────────────────────────────────────────────────
router.delete('/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(`DELETE FROM library_resources WHERE id = $1 RETURNING file_path`, [req.params.id]);
  if (!rows[0]) throw notFound('Resource not found');
  const filePath = path.join(config.uploads.dir, auth.schoolCode, 'library', path.basename(rows[0].file_path));
  fs.promises.unlink(filePath).catch(() => undefined);
  await audit(auth.q, auth.userId, 'library_deleted', 'library_resource', req.params.id, null, req.ip);
  res.json({ ok: true });
}));

export default router;
