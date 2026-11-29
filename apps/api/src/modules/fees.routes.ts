/**
 * Fees module: fee structures, invoice generation, payment recording,
 * collection summaries and parent/student fee visibility.
 *
 * Currency formatting is left to the client; amounts are NUMERIC(12,2) SLE.
 */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { ah, bad, notFound, parseBody, audit } from '../utils/http.js';

const router = Router();
router.use(authenticate);

// ── Fee structures ─────────────────────────────────────────────────────────
router.get('/fee-structures', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const termId = req.query.termId ? String(req.query.termId) : null;
  const { rows } = await auth.q(
    `SELECT f.id, f.name, f.amount, f.term_id, t.name AS term_name, f.class_id, c.name AS class_name
     FROM fee_structures f
     LEFT JOIN classes c ON c.id = f.class_id
     LEFT JOIN terms t ON t.id = f.term_id
     WHERE ($1::uuid IS NULL OR f.term_id = $1)
     ORDER BY t.seq NULLS LAST, c.seq NULLS LAST, f.name`,
    [termId],
  );
  res.json({ feeStructures: rows });
}));

router.post('/fee-structures', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    name: z.string().min(2).max(80),
    amount: z.number().positive().max(1_000_000),
    termId: z.string().uuid().nullable().optional(),
    classId: z.string().uuid().nullable().optional(),
  }), req.body);
  const { rows } = await auth.q(
    `INSERT INTO fee_structures (name, amount, term_id, class_id) VALUES ($1,$2,$3,$4) RETURNING *`,
    [body.name, body.amount, body.termId ?? null, body.classId ?? null],
  );
  await audit(auth.q, auth.userId, 'fee_structure_created', 'fee_structure', rows[0].id, body, req.ip);
  res.status(201).json({ feeStructure: rows[0] });
}));

router.delete('/fee-structures/:id', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rowCount } = await auth.q(`DELETE FROM fee_structures WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw notFound('Fee structure not found');
  await audit(auth.q, auth.userId, 'fee_structure_deleted', 'fee_structure', req.params.id, null, req.ip);
  res.json({ ok: true });
}));

// ── Invoice generation: bill every active student of a class for a term ────
router.post('/invoices/generate', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    termId: z.string().uuid(),
    classId: z.string().uuid().nullable().optional(), // null = whole school
  }), req.body);

  // Total per student = school-wide structures (class_id NULL) + their class structures
  const generated = await auth.q(    `WITH fee_totals AS (
       SELECT s.id AS student_id, COALESCE(SUM(f.amount), 0) AS amount_due
       FROM students s
       LEFT JOIN fee_structures f
         ON f.term_id = $1 AND (f.class_id IS NULL OR f.class_id = s.class_id)
       WHERE s.status = 'active'
         AND ($2::uuid IS NULL OR s.class_id = $2)
         AND EXISTS (SELECT 1 FROM fee_structures f2 WHERE f2.term_id = $1
                       AND (f2.class_id IS NULL OR f2.class_id = s.class_id))
       GROUP BY s.id
     )
     INSERT INTO invoices (student_id, term_id, amount_due, status)
     SELECT ft.student_id, $1, ft.amount_due, 'unpaid'
     FROM fee_totals ft
     WHERE ft.amount_due > 0
       AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.student_id = ft.student_id AND i.term_id = $1)
     RETURNING id, student_id, amount_due`,
    [body.termId, body.classId ?? null],
  );
  const created = (generated as any).rowCount ?? 0;
  await audit(auth.q, auth.userId, 'invoices_generated', 'term', body.termId,
    { count: created, classId: body.classId ?? null }, req.ip);
  res.status(201).json({ created });
}));

// ── Invoice listing (admin) ────────────────────────────────────────────────
router.get('/invoices', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const classId = req.query.classId ? String(req.query.classId) : null;
  const termId = req.query.termId ? String(req.query.termId) : null;
  const status = String(req.query.status ?? '');
  const { rows } = await auth.q(
    `SELECT i.id, i.amount_due, i.amount_paid, i.status, i.created_at,
            s.first_name, s.last_name, s.admission_no, c.name AS class_name, t.name AS term_name
     FROM invoices i
     JOIN students s ON s.id = i.student_id
     LEFT JOIN classes c ON c.id = s.class_id
     LEFT JOIN terms t ON t.id = i.term_id
     WHERE ($1::uuid IS NULL OR s.class_id = $1)
       AND ($2::uuid IS NULL OR i.term_id = $2)
       AND ($3 = '' OR i.status = $3)
     ORDER BY i.created_at DESC, s.last_name LIMIT 500`,
    [classId, termId, status],
  );
  res.json({ invoices: rows });
}));

// ── Record a payment ───────────────────────────────────────────────────────
router.post('/invoices/:id/payments', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const body = parseBody(z.object({
    amount: z.number().positive(),
    method: z.enum(['cash', 'orange_money', 'africell_money', 'bank', 'cheque']).default('cash'),
    reference: z.string().max(80).optional(),
  }), req.body);
  const result = await auth.q(
    `WITH paid AS (
       INSERT INTO payments (invoice_id, amount, method, reference, recorded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id
     )
     UPDATE invoices i
     SET amount_paid = LEAST(i.amount_due, i.amount_paid + $2),
         status = CASE WHEN i.amount_paid + $2 >= i.amount_due THEN 'paid'
                       WHEN i.amount_paid + $2 > 0 THEN 'partial' ELSE i.status END
     FROM paid
     WHERE i.id = $1
     RETURNING i.id, i.amount_due, i.amount_paid, i.status`,
    [req.params.id, body.amount, body.method, body.reference ?? null, auth.userId],
  );
  if (!result.rows[0]) throw notFound('Invoice not found');
  await audit(auth.q, auth.userId, 'payment_recorded', 'invoice', req.params.id, body, req.ip);
  res.status(201).json({ invoice: result.rows[0] });
}));

router.get('/invoices/:id/payments', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const { rows } = await auth.q(
    `SELECT p.id, p.amount, p.method, p.reference, p.paid_at, u.full_name AS recorded_by_name
     FROM payments p LEFT JOIN users u ON u.id = p.recorded_by
     WHERE p.invoice_id = $1 ORDER BY p.paid_at DESC`,
    [req.params.id],
  );
  res.json({ payments: rows });
}));

// ── Collection summary (admin) ─────────────────────────────────────────────
router.get('/summary', requireRole('admin'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  const termId = req.query.termId ? String(req.query.termId) : null;
  const { rows } = await auth.q(
    `SELECT COALESCE(SUM(amount_due),0)::float AS billed,
            COALESCE(SUM(amount_paid),0)::float AS collected,
            COUNT(*)::int AS invoice_count,
            COUNT(*) FILTER (WHERE status = 'paid')::int AS paid_count,
            COUNT(*) FILTER (WHERE status = 'unpaid')::int AS unpaid_count
     FROM invoices WHERE ($1::uuid IS NULL OR term_id = $1)`,
    [termId],
  );
  const s = rows[0];
  res.json({ summary: { ...s, outstanding: Math.max(0, s.billed - s.collected) } });
}));

// ── Parent / student view: only their own invoices ─────────────────────────
router.get('/my', requireRole('parent', 'student'), ah(async (req, res) => {
  const auth = (req as AuthedRequest).auth;
  let scoped = '';
  const params: unknown[] = [];
  if (auth.role === 'parent') {
    scoped = `AND s.id IN (SELECT gs.student_id FROM guardians g
                JOIN guardian_students gs ON gs.guardian_id = g.id WHERE g.user_id = $2)`;
    params.push(auth.userId);
  } else {
    scoped = `AND s.user_id = $2`;
    params.push(auth.userId);
  }
  const { rows } = await auth.q(
    `SELECT i.id, i.amount_due, i.amount_paid, i.status, i.created_at,
            s.first_name, s.last_name, s.admission_no, c.name AS class_name, t.name AS term_name
     FROM invoices i
     JOIN students s ON s.id = i.student_id
     LEFT JOIN classes c ON c.id = s.class_id
     LEFT JOIN terms t ON t.id = i.term_id
     WHERE ($1::uuid IS NULL OR i.term_id = $1) ${scoped}
     ORDER BY i.created_at DESC`,
    [req.query.termId ? String(req.query.termId) : null, ...params],
  );
  res.json({ invoices: rows });
}));

export default router;
