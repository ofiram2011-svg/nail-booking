require('dotenv').config();
const express     = require('express');
const cors        = require('cors');
const path        = require('path');
const rateLimit   = require('express-rate-limit');
const { initDb }  = require('./db/init');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── Middleware ────────────────────────────────────────────────────────────────

const isDev = process.env.NODE_ENV !== 'production';
const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',').map(s => s.trim()).filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);          // curl / same-origin / file://
    if (isDev)   return cb(null, true);           // allow all in development
    if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

// Serve widget + admin panel as static files
app.use('/booking', express.static(path.join(__dirname, 'public')));

// Serve the main nail art website from parent directory
app.use(express.static(path.join(__dirname, '..')));

// Global rate limiter
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'יותר מדי בקשות, נסה שוב מאוחר יותר' },
}));

// Strict limiter for booking creation
app.use('/api/appointments', rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { error: 'הגעת למגבלת הזמנות, נסה שוב בעוד שעה' },
}));

// ── Routes ────────────────────────────────────────────────────────────────────

app.use('/api/services',      require('./routes/services'));
app.use('/api/availability',  require('./routes/availability'));
app.use('/api/appointments',  require('./routes/appointments'));
app.use('/api/admin',         require('./routes/admin'));

// Health check
app.get('/api/health', (req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

// ── Error handler ─────────────────────────────────────────────────────────────

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'שגיאת שרת פנימית' });
});

// ── Start ─────────────────────────────────────────────────────────────────────

(async () => {
  await initDb();
  app.listen(PORT, () => {
    console.log(`\n🌸 Nail Booking Server running on http://localhost:${PORT}`);
    console.log(`   Widget:     http://localhost:${PORT}/booking/widget.js`);
    console.log(`   Admin:      http://localhost:${PORT}/booking/admin.html`);
    console.log(`   API health: http://localhost:${PORT}/api/health\n`);
  });
})();
