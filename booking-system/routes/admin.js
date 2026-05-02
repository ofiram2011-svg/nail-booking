const express = require('express');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const { getDb } = require('../db/init');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// ── POST /api/admin/login ────────────────────────────────────────────────────
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'נדרשים שם משתמש וסיסמה' });

  const admin = getDb().prepare('SELECT * FROM admins WHERE username=?').get(username);
  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
    return res.status(401).json({ error: 'שם משתמש או סיסמה שגויים' });
  }

  const token = jwt.sign(
    { id: admin.id, username: admin.username },
    process.env.JWT_SECRET,
    { expiresIn: '12h' }
  );
  res.json({ token, username: admin.username });
});

// ── GET /api/admin/appointments ──────────────────────────────────────────────
router.get('/appointments', requireAdmin, (req, res) => {
  const { status, from, to, search } = req.query;
  const db = getDb();

  let sql = `
    SELECT a.*, s.name as service_name, s.price as service_price, s.color as service_color
    FROM appointments a
    JOIN services s ON s.id = a.service_id
    WHERE 1=1
  `;
  const params = [];

  if (status)   { sql += ' AND a.status = ?';         params.push(status); }
  if (from)     { sql += ' AND a.date >= ?';           params.push(from); }
  if (to)       { sql += ' AND a.date <= ?';           params.push(to); }
  if (search)   {
    sql += ' AND (a.client_name LIKE ? OR a.client_phone LIKE ? OR a.client_email LIKE ?)';
    const s = `%${search}%`;
    params.push(s, s, s);
  }

  sql += ' ORDER BY a.date DESC, a.start_time DESC';

  res.json(db.prepare(sql).all(...params));
});

// ── GET /api/admin/appointments/today ───────────────────────────────────────
router.get('/appointments/today', requireAdmin, (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const rows  = getDb().prepare(`
    SELECT a.*, s.name as service_name, s.color as service_color
    FROM appointments a JOIN services s ON s.id=a.service_id
    WHERE a.date=? AND a.status != 'cancelled'
    ORDER BY a.start_time
  `).all(today);
  res.json(rows);
});

// ── GET /api/admin/stats ─────────────────────────────────────────────────────
router.get('/stats', requireAdmin, (req, res) => {
  const db    = getDb();
  const today = new Date().toISOString().split('T')[0];
  const [y, m] = today.split('-');
  const monthStart = `${y}-${m}-01`;
  const monthEnd   = `${y}-${m}-31`;

  const total      = db.prepare("SELECT COUNT(*) c FROM appointments WHERE status='confirmed'").get().c;
  const todayCount = db.prepare("SELECT COUNT(*) c FROM appointments WHERE date=? AND status='confirmed'").get(today).c;
  const monthCount = db.prepare("SELECT COUNT(*) c FROM appointments WHERE date>=? AND date<=? AND status='confirmed'").get(monthStart, monthEnd).c;
  const cancelled  = db.prepare("SELECT COUNT(*) c FROM appointments WHERE status='cancelled'").get().c;
  const revenue    = db.prepare(`
    SELECT COALESCE(SUM(s.price),0) total
    FROM appointments a JOIN services s ON s.id=a.service_id
    WHERE a.date>=? AND a.date<=? AND a.status='confirmed'
  `).get(monthStart, monthEnd).total;

  res.json({ total, todayCount, monthCount, cancelled, monthRevenue: revenue });
});

// ── PATCH /api/admin/appointments/:id/status ──────────────────────────────────
router.patch('/appointments/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body;
  const allowed = ['confirmed', 'cancelled', 'completed', 'no_show'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'סטטוס לא תקין' });
  getDb().prepare('UPDATE appointments SET status=? WHERE id=?').run(status, req.params.id);
  res.json({ ok: true });
});

// ── DELETE /api/admin/appointments/:id ──────────────────────────────────────
router.delete('/appointments/:id', requireAdmin, (req, res) => {
  getDb().prepare('DELETE FROM appointments WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ── GET /api/admin/export/csv ────────────────────────────────────────────────
router.get('/export/csv', requireAdmin, (req, res) => {
  const { from, to } = req.query;
  let sql = `
    SELECT a.id, a.date, a.start_time, a.end_time, a.status,
           a.client_name, a.client_email, a.client_phone,
           s.name as service, s.price, a.notes, a.created_at
    FROM appointments a JOIN services s ON s.id=a.service_id
    WHERE 1=1
  `;
  const params = [];
  if (from) { sql += ' AND a.date >= ?'; params.push(from); }
  if (to)   { sql += ' AND a.date <= ?'; params.push(to); }
  sql += ' ORDER BY a.date, a.start_time';

  const rows = getDb().prepare(sql).all(...params);
  const headers = ['מזהה','תאריך','שעת התחלה','שעת סיום','סטטוס','שם לקוחה','אימייל','טלפון','שירות','מחיר','הערות','נוצר ב'];
  const csv = [
    '\uFEFF' + headers.join(','),
    ...rows.map(r =>
      [r.id, r.date, r.start_time, r.end_time, r.status,
       `"${r.client_name}"`, r.client_email, r.client_phone,
       `"${r.service}"`, r.price, `"${(r.notes||'').replace(/"/g,'""')}"`, r.created_at]
      .join(',')
    )
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="appointments-${new Date().toISOString().split('T')[0]}.csv"`);
  res.send(csv);
});

// ── POST /api/admin/change-password ─────────────────────────────────────────
router.post('/change-password', requireAdmin, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: 'סיסמה חדשה חייבת להכיל לפחות 8 תווים' });
  }
  const admin = getDb().prepare('SELECT * FROM admins WHERE id=?').get(req.admin.id);
  if (!bcrypt.compareSync(currentPassword, admin.password_hash)) {
    return res.status(401).json({ error: 'סיסמה נוכחית שגויה' });
  }
  getDb()
    .prepare('UPDATE admins SET password_hash=? WHERE id=?')
    .run(bcrypt.hashSync(newPassword, 12), req.admin.id);
  res.json({ ok: true });
});

module.exports = router;
