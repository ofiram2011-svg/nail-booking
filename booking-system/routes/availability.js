const express = require('express');
const { query, validationResult } = require('express-validator');
const { getDb } = require('../db/init');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// ── Helpers ──────────────────────────────────────────────────────────────────

function timeToMin(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function minToTime(m) {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function getSlotsForDate(db, dateStr, serviceDuration) {
  const date       = new Date(dateStr + 'T00:00:00');
  const dayOfWeek  = date.getDay();

  const hours = db
    .prepare('SELECT * FROM business_hours WHERE day_of_week = ?')
    .get(dayOfWeek);

  if (!hours || !hours.is_open) return [];

  const openMin  = timeToMin(hours.open_time);
  const closeMin = timeToMin(hours.close_time);
  const INTERVAL = 30;

  const existingApts = db
    .prepare("SELECT start_time, end_time FROM appointments WHERE date=? AND status NOT IN ('cancelled')")
    .all(dateStr);

  const blockedSlots = db
    .prepare('SELECT start_time, end_time FROM blocked_slots WHERE date=?')
    .all(dateStr);

  const nowDate    = new Date();
  const todayStr   = nowDate.toISOString().split('T')[0];
  const isToday    = dateStr === todayStr;
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes() + 60; // 1-hour buffer

  const slots = [];

  for (let start = openMin; start + serviceDuration <= closeMin; start += INTERVAL) {
    const end = start + serviceDuration;

    if (isToday && start <= nowMinutes) continue;

    const conflict = existingApts.some(a => {
      const aStart = timeToMin(a.start_time);
      const aEnd   = timeToMin(a.end_time);
      return start < aEnd && end > aStart;
    });

    const blocked = blockedSlots.some(b => {
      const bStart = timeToMin(b.start_time);
      const bEnd   = timeToMin(b.end_time);
      return start < bEnd && end > bStart;
    });

    // Always include slot, mark available/unavailable
    slots.push({
      start_time: minToTime(start),
      end_time:   minToTime(end),
      available:  !conflict && !blocked,
    });
  }

  return slots;
}

// ── Routes ───────────────────────────────────────────────────────────────────

// GET /api/availability/slots?serviceId=1&date=2025-05-15
router.get('/slots',
  [
    query('serviceId').isInt().withMessage('serviceId חובה'),
    query('date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('תאריך לא תקין'),
  ],
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { serviceId, date } = req.query;
    const db = getDb();

    if (date < new Date().toISOString().split('T')[0]) {
      return res.json({ slots: [] });
    }

    const service = db.prepare('SELECT duration FROM services WHERE id=? AND active=1').get(serviceId);
    if (!service) return res.status(404).json({ error: 'שירות לא נמצא' });

    const slots = getSlotsForDate(db, date, service.duration);
    res.json({ slots });
  }
);

// GET /api/availability/month?serviceId=1&year=2025&month=5
router.get('/month',
  [
    query('serviceId').isInt(),
    query('year').isInt({ min: 2020, max: 2100 }),
    query('month').isInt({ min: 1, max: 12 }),
  ],
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { serviceId, year, month } = req.query;
    const db      = getDb();
    const service = db.prepare('SELECT duration FROM services WHERE id=? AND active=1').get(serviceId);
    if (!service) return res.status(404).json({ error: 'שירות לא נמצא' });

    const available = [];
    const daysInMonth = new Date(+year, +month, 0).getDate();
    const today       = new Date().toISOString().split('T')[0];

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      if (dateStr < today) continue;
      const slots = getSlotsForDate(db, dateStr, service.duration);
      if (slots.length > 0) available.push(dateStr);
    }

    res.json({ available });
  }
);

// GET /api/availability/hours  – admin
router.get('/hours', requireAdmin, (req, res) => {
  const hours = getDb()
    .prepare('SELECT * FROM business_hours ORDER BY day_of_week')
    .all();
  res.json(hours);
});

// PUT /api/availability/hours/:dayOfWeek  – admin
router.put('/hours/:dayOfWeek', requireAdmin, (req, res) => {
  const { is_open, open_time, close_time } = req.body;
  getDb().prepare(`
    UPDATE business_hours SET is_open=?,open_time=?,close_time=?
    WHERE day_of_week=?
  `).run(is_open ? 1 : 0, open_time, close_time, req.params.dayOfWeek);
  res.json({ ok: true });
});

// GET /api/availability/blocked  – admin
router.get('/blocked', requireAdmin, (req, res) => {
  const { from, to } = req.query;
  let stmt;
  if (from && to) {
    stmt = getDb().prepare('SELECT * FROM blocked_slots WHERE date>=? AND date<=? ORDER BY date,start_time');
    return res.json(stmt.all(from, to));
  }
  res.json(getDb().prepare('SELECT * FROM blocked_slots ORDER BY date,start_time').all());
});

// POST /api/availability/blocked  – admin
router.post('/blocked', requireAdmin, (req, res) => {
  const { date, start_time, end_time, reason } = req.body;
  if (!date || !start_time || !end_time) {
    return res.status(400).json({ error: 'date, start_time, end_time חובה' });
  }
  const result = getDb()
    .prepare('INSERT INTO blocked_slots (date,start_time,end_time,reason) VALUES (?,?,?,?)')
    .run(date, start_time, end_time, reason || '');
  res.status(201).json({ id: result.lastInsertRowid });
});

// DELETE /api/availability/blocked/:id  – admin
router.delete('/blocked/:id', requireAdmin, (req, res) => {
  getDb().prepare('DELETE FROM blocked_slots WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
