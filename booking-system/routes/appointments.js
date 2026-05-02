const express    = require('express');
const { body, validationResult } = require('express-validator');
const { getDb }  = require('../db/init');
const { generateToken } = require('../utils/tokens');
const { sendConfirmation, sendCancellationConfirmation, sendAdminNotification } = require('../utils/email');

const router = express.Router();

function timeToMin(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// ── POST /api/appointments  – book ──────────────────────────────────────────
router.post('/',
  [
    body('service_id').isInt().withMessage('service_id חובה'),
    body('date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('תאריך לא תקין'),
    body('start_time').matches(/^\d{2}:\d{2}$/).withMessage('שעת התחלה לא תקינה'),
    body('client_name').trim().notEmpty().withMessage('שם חובה'),
    body('client_email').isEmail().normalizeEmail().withMessage('אימייל לא תקין'),
    body('client_phone').optional({ checkFalsy: true }),
  ],
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { service_id, date, start_time, client_name, client_email, client_phone, notes } = req.body;
    const db = getDb();

    const service = db.prepare('SELECT * FROM services WHERE id=? AND active=1').get(service_id);
    if (!service) return res.status(404).json({ error: 'שירות לא נמצא' });

    const endMin   = timeToMin(start_time) + service.duration;
    const end_time = `${String(Math.floor(endMin / 60)).padStart(2,'0')}:${String(endMin % 60).padStart(2,'0')}`;

    // Concurrency-safe booking using exclusive transaction
    let result;
    db.exec('BEGIN EXCLUSIVE');
    try {
      const conflict = db.prepare(`
        SELECT id FROM appointments
        WHERE date=? AND status NOT IN ('cancelled')
          AND start_time < ? AND end_time > ?
      `).get(date, end_time, start_time);

      if (conflict) {
        db.exec('ROLLBACK');
        return res.status(409).json({ error: 'השעה הזאת כבר תפוסה' });
      }

      const token = generateToken();
      const ins = db.prepare(`
        INSERT INTO appointments
          (service_id,client_name,client_email,client_phone,date,start_time,end_time,manage_token,notes)
        VALUES (?,?,?,?,?,?,?,?,?)
      `).run(service_id, client_name, client_email, client_phone, date, start_time, end_time, token, notes || '');

      db.exec('COMMIT');
      result = { id: ins.lastInsertRowid, manage_token: token };
    } catch(txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }
    if (result.error) return res.status(409).json({ error: result.error });

    const appointment = db.prepare('SELECT * FROM appointments WHERE id=?').get(result.id);

    // שלח אימייל אישור ללקוח
    sendConfirmation(appointment, service).catch(console.error);
    sendAdminNotification(appointment, service).catch(console.error);

    res.status(201).json({
      id:           appointment.id,
      manage_token: appointment.manage_token,
      date:         appointment.date,
      start_time:   appointment.start_time,
      end_time:     appointment.end_time,
      service:      { name: service.name, price: service.price },
    });
  }
);

// ── GET /api/appointments/:token  – view appointment ────────────────────────
router.get('/:token', (req, res) => {
  const db  = getDb();
  const apt = db.prepare('SELECT * FROM appointments WHERE manage_token=?').get(req.params.token);
  if (!apt) return res.status(404).json({ error: 'תור לא נמצא' });

  const service = db.prepare('SELECT * FROM services WHERE id=?').get(apt.service_id);
  res.json({ ...apt, service });
});

// ── GET /api/appointments/:token/view  – cancel page redirect ───────────────
router.get('/:token/view', (req, res) => {
  const apt = getDb()
    .prepare('SELECT id FROM appointments WHERE manage_token=?')
    .get(req.params.token);
  if (!apt) return res.status(404).send('תור לא נמצא');
  // Redirect to manage page on frontend (adjust URL as needed)
  res.redirect(`${process.env.BASE_URL}?manage=${req.params.token}`);
});

// ── GET /api/appointments/:token/cancel-page  – email link handler ───────────
router.get('/:token/cancel-page', (req, res) => {
  res.redirect(`${process.env.BASE_URL}?manage=${req.params.token}`);
});

// ── POST /api/appointments/:token/cancel  – cancel ──────────────────────────
router.post('/:token/cancel', (req, res) => {
  const db  = getDb();
  const apt = db.prepare("SELECT * FROM appointments WHERE manage_token=?").get(req.params.token);
  if (!apt) return res.status(404).json({ error: 'תור לא נמצא' });
  if (apt.status === 'cancelled') return res.status(409).json({ error: 'התור כבר בוטל' });

  const today = new Date().toISOString().split('T')[0];
  if (apt.date < today) return res.status(400).json({ error: 'לא ניתן לבטל תור שכבר עבר' });

  db.prepare("UPDATE appointments SET status='cancelled' WHERE manage_token=?").run(req.params.token);

  const service = db.prepare('SELECT * FROM services WHERE id=?').get(apt.service_id);
  sendCancellationConfirmation(apt, service).catch(console.error);

  res.json({ ok: true });
});

module.exports = router;
