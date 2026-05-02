require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const path   = require('path');
const fs     = require('fs');

const DB_PATH = path.join(__dirname, 'appointments.sqlite');

// ── sql.js compatibility wrapper (mimics better-sqlite3 API) ──────────────────

class SqlJsDb {
  constructor(sqlDb) {
    this._db  = sqlDb;
    this._inTx = false;
  }

  exec(sql) {
    const cmd = sql.trim().toUpperCase().split(/\s/)[0];
    if (cmd === 'BEGIN')    this._inTx = true;
    if (cmd === 'COMMIT' || cmd === 'ROLLBACK') this._inTx = false;
    this._db.run(sql);
    if (cmd === 'COMMIT') this._save();
  }

  prepare(sql) { return new SqlJsStatement(this, sql); }

  // Called by routes after every mutating operation
  _save() {
    if (this._inTx) return;
    const data = this._db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  }

  _run(sql, params) {
    this._db.run(sql, params);
    const rowid = this._db.exec('SELECT last_insert_rowid()')[0].values[0][0];
    const chg   = this._db.getRowsModified();
    this._save();
    return { lastInsertRowid: rowid, changes: chg };
  }

  _get(sql, params) {
    const stmt = this._db.prepare(sql);
    if (params.length) stmt.bind(params);
    const row = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    return row;
  }

  _all(sql, params) {
    const stmt = this._db.prepare(sql);
    if (params.length) stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  }
}

class SqlJsStatement {
  constructor(db, sql) { this._db = db; this._sql = sql; }
  run(...args)  { return this._db._run(this._sql, args); }
  get(...args)  { return this._db._get(this._sql, args); }
  all(...args)  { return this._db._all(this._sql, args); }
}

// ── Module state ──────────────────────────────────────────────────────────────

let dbWrapper = null;
function getDb() { return dbWrapper; }

// ── initDb (async – must be awaited before server.listen) ────────────────────

async function initDb() {
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();

  let sqlDb;
  if (fs.existsSync(DB_PATH)) {
    sqlDb = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    sqlDb = new SQL.Database();
  }

  dbWrapper = new SqlJsDb(sqlDb);

  // ── Schema ──────────────────────────────────────────────────────────────────
  sqlDb.run(`
    CREATE TABLE IF NOT EXISTS services (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT    NOT NULL,
      description TEXT    NOT NULL DEFAULT '',
      duration    INTEGER NOT NULL DEFAULT 60,
      price       INTEGER NOT NULL DEFAULT 0,
      color       TEXT    NOT NULL DEFAULT '#F4B8C8',
      active      INTEGER NOT NULL DEFAULT 1,
      sort_order  INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS business_hours (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      day_of_week INTEGER NOT NULL UNIQUE,
      is_open     INTEGER NOT NULL DEFAULT 1,
      open_time   TEXT    NOT NULL DEFAULT '09:00',
      close_time  TEXT    NOT NULL DEFAULT '20:00'
    );
    CREATE TABLE IF NOT EXISTS blocked_slots (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      date       TEXT    NOT NULL,
      start_time TEXT    NOT NULL,
      end_time   TEXT    NOT NULL,
      reason     TEXT    NOT NULL DEFAULT '',
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS appointments (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      service_id   INTEGER NOT NULL,
      client_name  TEXT    NOT NULL,
      client_email TEXT    NOT NULL,
      client_phone TEXT    NOT NULL,
      date         TEXT    NOT NULL,
      start_time   TEXT    NOT NULL,
      end_time     TEXT    NOT NULL,
      status       TEXT    NOT NULL DEFAULT 'confirmed',
      manage_token TEXT    NOT NULL UNIQUE,
      notes        TEXT    NOT NULL DEFAULT '',
      created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS admins (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      username      TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const db = dbWrapper;

  // Seed business hours
  if (!db.prepare('SELECT COUNT(*) c FROM business_hours').get().c) {
    const ih = db.prepare('INSERT INTO business_hours (day_of_week,is_open,open_time,close_time) VALUES (?,?,?,?)');
    [[0,1,'09:00','20:00'],[1,1,'09:00','20:00'],[2,1,'09:00','20:00'],
     [3,1,'09:00','20:00'],[4,1,'09:00','20:00'],[5,1,'09:00','14:00'],[6,0,'09:00','14:00']]
    .forEach(r => ih.run(...r));
  }

  // Seed services
  if (!db.prepare('SELECT COUNT(*) c FROM services').get().c) {
    const is_ = db.prepare('INSERT INTO services (name,description,duration,price,color,sort_order) VALUES (?,?,?,?,?,?)');
    is_.run('מניקור מכשירי','ניקוי, צורה וטיפול עמוק בעור',45,80,'#F4B8C8',1);
    is_.run("לק ג'ל","לק ג'ל עמיד עם עשרות גוונים",60,120,'#D4637A',2);
    is_.run('בנייה בגל','הארכת ציפורניים עם גל/אקריליק',90,180,'#E8D5C4',3);
    is_.run('עיצוב אמנותי','ציורים, ריינסטונים, תוספות',30,50,'#F9C4D2',4);
    is_.run("הסרת לק ג'ל","הסרה עדינה ומקצועית",25,40,'#FAFAF8',5);
    is_.run('חבילת כלה','טיפול מלא + עיצוב חתונה',120,350,'#FFD700',6);
  }

  // Seed admin
  if (!db.prepare('SELECT COUNT(*) c FROM admins').get().c) {
    const username = process.env.ADMIN_USERNAME || 'admin';
    const password = process.env.ADMIN_PASSWORD || 'Admin1234!';
    db.prepare('INSERT INTO admins (username,password_hash) VALUES (?,?)').run(username, bcrypt.hashSync(password, 12));
    console.log(`[DB] Admin created: ${username}`);
  }

  // Persist initial state
  dbWrapper._save();
  console.log('[DB] Database ready at', DB_PATH);
}

module.exports = { getDb, initDb };
