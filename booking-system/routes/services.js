const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDb } = require('../db/init');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/services  – public
router.get('/', (req, res) => {
  const services = getDb()
    .prepare('SELECT * FROM services WHERE active = 1 ORDER BY sort_order, id')
    .all();
  res.json(services);
});

// GET /api/services/all  – admin (includes inactive)
router.get('/all', requireAdmin, (req, res) => {
  const services = getDb()
    .prepare('SELECT * FROM services ORDER BY sort_order, id')
    .all();
  res.json(services);
});

// POST /api/services  – admin
router.post('/',
  requireAdmin,
  [
    body('name').trim().notEmpty().withMessage('שם שירות חובה'),
    body('duration').isInt({ min: 5, max: 480 }).withMessage('משך בין 5 ל-480 דקות'),
    body('price').isInt({ min: 0 }).withMessage('מחיר לא תקין'),
  ],
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { name, description, duration, price, color, sort_order } = req.body;
    const result = getDb()
      .prepare('INSERT INTO services (name,description,duration,price,color,sort_order) VALUES (?,?,?,?,?,?)')
      .run(name, description || '', duration, price, color || '#F4B8C8', sort_order || 0);

    res.status(201).json({ id: result.lastInsertRowid });
  }
);

// PUT /api/services/:id  – admin
router.put('/:id', requireAdmin, (req, res) => {
  const { name, description, duration, price, color, active, sort_order } = req.body;
  const db = getDb();
  const svc = db.prepare('SELECT id FROM services WHERE id = ?').get(req.params.id);
  if (!svc) return res.status(404).json({ error: 'לא נמצא' });

  db.prepare(`
    UPDATE services SET name=?,description=?,duration=?,price=?,color=?,active=?,sort_order=?
    WHERE id=?
  `).run(name, description || '', duration, price, color || '#F4B8C8',
         active === false || active === 0 ? 0 : 1, sort_order || 0, req.params.id);

  res.json({ ok: true });
});

// DELETE /api/services/:id  – admin
router.delete('/:id', requireAdmin, (req, res) => {
  const db = getDb();
  const used = db
    .prepare("SELECT COUNT(*) as c FROM appointments WHERE service_id=? AND status='confirmed'")
    .get(req.params.id).c;
  if (used > 0) return res.status(409).json({ error: 'לשירות זה יש תורים פעילים' });

  db.prepare('DELETE FROM services WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
