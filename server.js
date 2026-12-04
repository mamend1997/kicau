const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');
const express = require('express');

if (typeof process.loadEnvFile === 'function') {
  try { process.loadEnvFile('.env'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

const app = express();
const port = process.env.PORT || 3000;
const dataDirectory = process.env.DATA_DIRECTORY || __dirname;
if (process.env.NODE_ENV === 'production' && !process.env.DATA_DIRECTORY && !process.env.DATABASE_PATH) {
  console.warn('PERINGATAN: DATABASE_PATH/DATA_DIRECTORY belum diset. Data SQLite dapat hilang saat redeploy. Tambahkan Railway Volume dan set DATA_DIRECTORY=/data.');
}
fs.mkdirSync(dataDirectory, { recursive: true });
const databasePath = process.env.DATABASE_PATH || path.join(dataDirectory, 'database.db');
const db = new Database(databasePath);
console.log(`SQLite database: ${databasePath}`);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
db.pragma('synchronous = NORMAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS kelas_lomba (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    no_urut INTEGER NOT NULL UNIQUE,
    jenis_burung TEXT NOT NULL,
    kelas TEXT NOT NULL,
    harga INTEGER NOT NULL CHECK (harga >= 0),
    gantangan TEXT NOT NULL,
    is_highlight INTEGER NOT NULL DEFAULT 0 CHECK (is_highlight IN (0, 1))
  );
  CREATE TABLE IF NOT EXISTS pesanan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kode_urut TEXT NOT NULL UNIQUE,
    nama_pemesan TEXT NOT NULL,
    no_wa TEXT NOT NULL DEFAULT '',
    total_tiket INTEGER NOT NULL DEFAULT 0,
    total_bayar INTEGER NOT NULL DEFAULT 0,
    status_bayar TEXT NOT NULL DEFAULT 'BELUM LUNAS' CHECK (status_bayar IN ('BELUM LUNAS', 'LUNAS')),
    detail_items TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

const seedClasses = [
  [1, 'MB DEWASA A', 'PASI MIN', 120000, 'G24', 0],
  [2, 'MB MUDA A', 'PASI YANMA', 120000, 'G24', 0],
  [3, 'CUCAK HIJAU', 'KOMUNITAS', 55000, 'G24', 0],
  [4, 'KACER', 'KOMUNITAS', 55000, 'G24', 0],
  [5, 'MB DEWASA', 'PASI OPS', 260000, 'G24', 0],
  [6, 'MB MUDA', 'PASI PROVOS', 160000, 'G24', 0],
  [7, 'CUCAK HIJAU', 'PASI LOG', 85000, 'G24', 0],
  [8, 'KACER', 'PASI LOG', 85000, 'G24', 0],
  [9, 'MB DEWASA A', 'PASI PROVOS', 160000, 'G24', 0],
  [10, 'MB MUDA B', 'PASI YANMA', 120000, 'G24', 0],
  [11, 'MB DEWASA', 'DANYON', 360000, 'G24', 1],
  [12, 'MB DEWASA B', 'PASI MIN', 120000, 'G16', 0],
  [13, 'CUCAK HIJAU A', 'DANKI BRIMOB', 65000, 'G24', 0],
  [14, 'KACER A', 'DANKI BRIMOB', 65000, 'G24', 0],
  [15, 'MB DEWASA', 'WADANYON', 260000, 'G24', 1],
  [16, 'MB MUDA A', 'PASI LOG', 85000, 'G24', 0],
  [17, 'CUCAK HIJAU B', 'DANKI BRIMOB', 65000, 'G24', 0],
  [18, 'KACER B', 'DANKI BRIMOB', 65000, 'G24', 0],
  [19, 'MB DEWASA B', 'PASI PROVOS', 160000, 'G24', 0],
  [20, 'MB MUDA B', 'PASI LOG', 85000, 'G24', 0],
  [21, 'CUCAK HIJAU', 'LOSGAN', 55000, 'G24', 0],
  [22, 'KACER', 'LOSGAN', 55000, 'G24', 0]
];

if (db.prepare('SELECT COUNT(*) AS count FROM kelas_lomba').get().count === 0) {
  const insertClass = db.prepare(`
    INSERT INTO kelas_lomba (no_urut, jenis_burung, kelas, harga, gantangan, is_highlight)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const seed = db.transaction((rows) => rows.forEach((row) => insertClass.run(...row)));
  seed(seedClasses);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    event_date TEXT NOT NULL,
    location TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
    max_tickets_per_order INTEGER NOT NULL DEFAULT 99 CHECK (max_tickets_per_order > 0),
    hold_minutes INTEGER NOT NULL DEFAULT 1440 CHECK (hold_minutes > 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

const eventColumns = db.prepare('PRAGMA table_info(events)').all();
if (!eventColumns.some((column) => column.name === 'start_time')) db.exec("ALTER TABLE events ADD COLUMN start_time TEXT NOT NULL DEFAULT ''");
if (!eventColumns.some((column) => column.name === 'is_archived')) db.exec('ALTER TABLE events ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))');
if (!eventColumns.some((column) => column.name === 'max_tickets_per_order')) db.exec('ALTER TABLE events ADD COLUMN max_tickets_per_order INTEGER NOT NULL DEFAULT 99');
if (!eventColumns.some((column) => column.name === 'hold_minutes')) db.exec('ALTER TABLE events ADD COLUMN hold_minutes INTEGER NOT NULL DEFAULT 1440');
if (!eventColumns.some((column) => column.name === 'banner_data')) db.exec("ALTER TABLE events ADD COLUMN banner_data TEXT NOT NULL DEFAULT ''");
if (!eventColumns.some((column) => column.name === 'poster_brosur_data')) db.exec("ALTER TABLE events ADD COLUMN poster_brosur_data TEXT NOT NULL DEFAULT ''");
if (!eventColumns.some((column) => column.name === 'poster_jadwal_data')) db.exec("ALTER TABLE events ADD COLUMN poster_jadwal_data TEXT NOT NULL DEFAULT ''");
if (!eventColumns.some((column) => column.name === 'catatan_event')) db.exec("ALTER TABLE events ADD COLUMN catatan_event TEXT NOT NULL DEFAULT ''");
if (!eventColumns.some((column) => column.name === 'supporting_images_data')) db.exec("ALTER TABLE events ADD COLUMN supporting_images_data TEXT NOT NULL DEFAULT '[]'");

let defaultEvent = db.prepare('SELECT * FROM events ORDER BY id LIMIT 1').get();
if (!defaultEvent) {
  const result = db.prepare(`
    INSERT INTO events (title, event_date, location, is_active)
    VALUES (?, ?, ?, 1)
  `).run('SEPTEMBER CERIA - RMC ARENA', '2026-09-20', 'RMC ARENA - GUNUNG CUPU - SINDANGKASIH CIAMIS - JAWA BARAT');
  defaultEvent = db.prepare('SELECT * FROM events WHERE id = ?').get(result.lastInsertRowid);
}

const classColumns = db.prepare('PRAGMA table_info(kelas_lomba)').all();
if (!classColumns.some((column) => column.name === 'event_id')) {
  db.exec(`
    ALTER TABLE kelas_lomba RENAME TO kelas_lomba_legacy;
    CREATE TABLE kelas_lomba (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      no_urut INTEGER NOT NULL,
      jenis_burung TEXT NOT NULL,
      kelas TEXT NOT NULL,
      harga INTEGER NOT NULL CHECK (harga >= 0),
      gantangan TEXT NOT NULL,
      kuota_total INTEGER NOT NULL CHECK (kuota_total >= 0),
      kuota_tersisa INTEGER NOT NULL CHECK (kuota_tersisa >= 0),
      is_highlight INTEGER NOT NULL DEFAULT 0 CHECK (is_highlight IN (0, 1)),
      UNIQUE (event_id, no_urut)
    );
  `);
  db.prepare(`
    INSERT INTO kelas_lomba (id, event_id, no_urut, jenis_burung, kelas, harga, gantangan, kuota_total, kuota_tersisa, is_highlight)
    SELECT id, ?, no_urut, jenis_burung, kelas, harga, gantangan, 50, 50, is_highlight
    FROM kelas_lomba_legacy ORDER BY no_urut
  `).run(defaultEvent.id);
  db.exec('DROP TABLE kelas_lomba_legacy');
}

const classColumnInfo = db.prepare('PRAGMA table_info(kelas_lomba)').all();
if (!classColumnInfo.some((column) => column.name === 'sesi')) db.exec("ALTER TABLE kelas_lomba ADD COLUMN sesi TEXT NOT NULL DEFAULT ''");
if (!classColumnInfo.some((column) => column.name === 'waktu')) db.exec("ALTER TABLE kelas_lomba ADD COLUMN waktu TEXT NOT NULL DEFAULT ''");
if (!classColumnInfo.some((column) => column.name === 'keterangan')) db.exec("ALTER TABLE kelas_lomba ADD COLUMN keterangan TEXT NOT NULL DEFAULT ''");

if (!db.prepare('PRAGMA table_info(pesanan)').all().some((column) => column.name === 'event_id')) {
  db.exec('ALTER TABLE pesanan ADD COLUMN event_id INTEGER REFERENCES events(id)');
  db.prepare('UPDATE pesanan SET event_id = ? WHERE event_id IS NULL').run(defaultEvent.id);
}
db.exec('CREATE INDEX IF NOT EXISTS idx_pesanan_event ON pesanan(event_id, id DESC)');

db.exec(`
  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS whatsapp_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT NOT NULL DEFAULT '',
    event_type TEXT NOT NULL,
    status TEXT NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    response TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
  CREATE TABLE IF NOT EXISTS registration_otps (
    phone TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    resend_after INTEGER NOT NULL,
    window_started_at INTEGER NOT NULL,
    send_count INTEGER NOT NULL DEFAULT 1,
    attempts INTEGER NOT NULL DEFAULT 0
  );
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS kasera_webhook_events (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL DEFAULT '',
    received_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS master_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL CHECK (category IN ('bird', 'class', 'gantangan')),
    name TEXT NOT NULL COLLATE NOCASE,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (category, name)
  );
`);
for (const [category, column] of [['bird', 'jenis_burung'], ['class', 'kelas'], ['gantangan', 'gantangan']]) {
  db.prepare(`INSERT OR IGNORE INTO master_data (category, name) SELECT ?, TRIM(${column}) FROM kelas_lomba WHERE TRIM(${column}) <> ''`).run(category);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    no_wa TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL CHECK (role IN ('buyer', 'admin')),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

if (!db.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'no_wa')) {
  db.exec("ALTER TABLE users ADD COLUMN no_wa TEXT NOT NULL DEFAULT ''");
}
if (!db.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'address')) {
  db.exec("ALTER TABLE users ADD COLUMN address TEXT NOT NULL DEFAULT ''");
}
if (!db.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'status')) {
  db.exec("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE'");
}
if (!db.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'deleted_at')) {
  db.exec('ALTER TABLE users ADD COLUMN deleted_at TEXT');
}
if (!db.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'deleted_status')) {
  db.exec("ALTER TABLE users ADD COLUMN deleted_status TEXT NOT NULL DEFAULT 'ACTIVE'");
}
if (!db.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'photo_data')) {
  db.exec("ALTER TABLE users ADD COLUMN photo_data TEXT NOT NULL DEFAULT ''");
}
if (!db.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'pin_salt')) {
  db.exec("ALTER TABLE users ADD COLUMN pin_salt TEXT NOT NULL DEFAULT ''");
}
if (!db.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'pin_hash')) {
  db.exec("ALTER TABLE users ADD COLUMN pin_hash TEXT NOT NULL DEFAULT ''");
}

if (!db.prepare('PRAGMA table_info(pesanan)').all().some((column) => column.name === 'user_id')) {
  db.exec('ALTER TABLE pesanan ADD COLUMN user_id INTEGER REFERENCES users(id)');
}
const orderColumns = db.prepare('PRAGMA table_info(pesanan)').all();
const addOrderColumn = (name, sql) => {
  if (!orderColumns.some((column) => column.name === name)) db.exec(sql);
};
addOrderColumn('afiliasi', "ALTER TABLE pesanan ADD COLUMN afiliasi TEXT NOT NULL DEFAULT ''");
addOrderColumn('catatan_transfer', "ALTER TABLE pesanan ADD COLUMN catatan_transfer TEXT NOT NULL DEFAULT ''");
addOrderColumn('bukti_transfer', "ALTER TABLE pesanan ADD COLUMN bukti_transfer TEXT NOT NULL DEFAULT ''");
addOrderColumn('expires_at', 'ALTER TABLE pesanan ADD COLUMN expires_at INTEGER');
addOrderColumn('nomor_gantangan', "ALTER TABLE pesanan ADD COLUMN nomor_gantangan TEXT NOT NULL DEFAULT ''");
addOrderColumn('nomor_tiket', "ALTER TABLE pesanan ADD COLUMN nomor_tiket TEXT NOT NULL DEFAULT '[]'");
addOrderColumn('metode_pembayaran', "ALTER TABLE pesanan ADD COLUMN metode_pembayaran TEXT NOT NULL DEFAULT ''");
addOrderColumn('payment_state', "ALTER TABLE pesanan ADD COLUMN payment_state TEXT NOT NULL DEFAULT 'BELUM_BAYAR'");
addOrderColumn('payment_rejection_reason', 'ALTER TABLE pesanan ADD COLUMN payment_rejection_reason TEXT NOT NULL DEFAULT \'\'');
addOrderColumn('catatan_pembatalan', "ALTER TABLE pesanan ADD COLUMN catatan_pembatalan TEXT NOT NULL DEFAULT ''");
addOrderColumn('refund_status', "ALTER TABLE pesanan ADD COLUMN refund_status TEXT NOT NULL DEFAULT 'NONE'");
addOrderColumn('refund_note', "ALTER TABLE pesanan ADD COLUMN refund_note TEXT NOT NULL DEFAULT ''");
addOrderColumn('refund_account', "ALTER TABLE pesanan ADD COLUMN refund_account TEXT NOT NULL DEFAULT ''");
addOrderColumn('refund_admin_note', "ALTER TABLE pesanan ADD COLUMN refund_admin_note TEXT NOT NULL DEFAULT ''");
addOrderColumn('refund_requested_at', 'ALTER TABLE pesanan ADD COLUMN refund_requested_at TEXT');
addOrderColumn('refund_updated_at', 'ALTER TABLE pesanan ADD COLUMN refund_updated_at TEXT');
addOrderColumn('kasera_transaction_id', "ALTER TABLE pesanan ADD COLUMN kasera_transaction_id TEXT NOT NULL DEFAULT ''");
addOrderColumn('kasera_external_id', "ALTER TABLE pesanan ADD COLUMN kasera_external_id TEXT NOT NULL DEFAULT ''");
addOrderColumn('kasera_payreq_id', "ALTER TABLE pesanan ADD COLUMN kasera_payreq_id TEXT NOT NULL DEFAULT ''");
addOrderColumn('kasera_checkout_url', "ALTER TABLE pesanan ADD COLUMN kasera_checkout_url TEXT NOT NULL DEFAULT ''");
addOrderColumn('kasera_payment_data', "ALTER TABLE pesanan ADD COLUMN kasera_payment_data TEXT NOT NULL DEFAULT '{}'");
db.prepare(`
  UPDATE pesanan SET expires_at = (CAST(strftime('%s', created_at) AS INTEGER) + 86400) * 1000
  WHERE expires_at IS NULL
`).run();

const orderTableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'pesanan'").get().sql;
if (!orderTableSql.includes("'PENDING'") || !orderTableSql.includes("'DITOLAK'")) {
  db.exec(`
    ALTER TABLE pesanan RENAME TO pesanan_legacy;
    CREATE TABLE pesanan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER REFERENCES events(id),
      user_id INTEGER REFERENCES users(id),
      kode_urut TEXT NOT NULL UNIQUE,
      nama_pemesan TEXT NOT NULL,
      no_wa TEXT NOT NULL DEFAULT '',
      afiliasi TEXT NOT NULL DEFAULT '',
      total_tiket INTEGER NOT NULL DEFAULT 0,
      total_bayar INTEGER NOT NULL DEFAULT 0,
      status_bayar TEXT NOT NULL DEFAULT 'BELUM LUNAS' CHECK (status_bayar IN ('BELUM LUNAS', 'PENDING', 'LUNAS', 'DITOLAK', 'BATAL')),
      detail_items TEXT NOT NULL DEFAULT '[]',
      catatan_transfer TEXT NOT NULL DEFAULT '',
      bukti_transfer TEXT NOT NULL DEFAULT '',
      expires_at INTEGER,
      nomor_gantangan TEXT NOT NULL DEFAULT '',
      nomor_tiket TEXT NOT NULL DEFAULT '[]',
      metode_pembayaran TEXT NOT NULL DEFAULT '',
      payment_state TEXT NOT NULL DEFAULT 'BELUM_BAYAR',
      payment_rejection_reason TEXT NOT NULL DEFAULT '',
      catatan_pembatalan TEXT NOT NULL DEFAULT '',
      refund_status TEXT NOT NULL DEFAULT 'NONE' CHECK (refund_status IN ('NONE', 'PERLU_PENGEMBALIAN', 'DIAJUKAN', 'DIPROSES', 'DIBAYARKAN', 'DITOLAK')),
      refund_note TEXT NOT NULL DEFAULT '',
      refund_account TEXT NOT NULL DEFAULT '',
      refund_admin_note TEXT NOT NULL DEFAULT '',
      refund_requested_at TEXT,
      refund_updated_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
    INSERT INTO pesanan (id, event_id, user_id, kode_urut, nama_pemesan, no_wa, afiliasi, total_tiket, total_bayar, status_bayar, detail_items, catatan_transfer, bukti_transfer, expires_at, nomor_gantangan, nomor_tiket, metode_pembayaran, payment_state, payment_rejection_reason, catatan_pembatalan, refund_status, refund_note, refund_account, refund_admin_note, refund_requested_at, refund_updated_at, created_at)
    SELECT id, event_id, user_id, kode_urut, nama_pemesan, no_wa, afiliasi, total_tiket, total_bayar, status_bayar, detail_items, catatan_transfer, bukti_transfer, expires_at, nomor_gantangan, nomor_tiket, metode_pembayaran, payment_state, payment_rejection_reason, catatan_pembatalan, refund_status, refund_note, refund_account, refund_admin_note, refund_requested_at, refund_updated_at, created_at
    FROM pesanan_legacy;
    DROP TABLE pesanan_legacy;
  `);
}
const migratedOrderColumns = new Set(db.prepare('PRAGMA table_info(pesanan)').all().map((column) => column.name));
for (const [name, definition] of [
  ['kasera_transaction_id', "TEXT NOT NULL DEFAULT ''"],
  ['kasera_external_id', "TEXT NOT NULL DEFAULT ''"],
  ['kasera_payreq_id', "TEXT NOT NULL DEFAULT ''"],
  ['kasera_checkout_url', "TEXT NOT NULL DEFAULT ''"],
  ['kasera_payment_data', "TEXT NOT NULL DEFAULT '{}'" ]
]) {
  if (!migratedOrderColumns.has(name)) db.exec(`ALTER TABLE pesanan ADD COLUMN ${name} ${definition}`);
}
db.exec('CREATE INDEX IF NOT EXISTS idx_pesanan_event ON pesanan(event_id, id DESC)');
db.exec('CREATE INDEX IF NOT EXISTS idx_pesanan_user ON pesanan(user_id, id DESC)');
db.exec(`
  CREATE TABLE IF NOT EXISTS class_tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES pesanan(id) ON DELETE CASCADE,
    event_id INTEGER NOT NULL REFERENCES events(id),
    class_id INTEGER NOT NULL REFERENCES kelas_lomba(id),
    ticket_no INTEGER NOT NULL,
    ticket_code TEXT NOT NULL UNIQUE,
    gantangan TEXT NOT NULL,
    owner_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (class_id, ticket_no)
  );
  CREATE INDEX IF NOT EXISTS idx_class_tickets_order ON class_tickets(order_id);
  CREATE TABLE IF NOT EXISTS class_ticket_sequences (
    class_id INTEGER PRIMARY KEY REFERENCES kelas_lomba(id),
    next_no INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    action TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    order_id INTEGER REFERENCES pesanan(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, id DESC);
`);
if (!db.prepare('PRAGMA table_info(class_tickets)').all().some((column) => column.name === 'owner_name')) {
  db.exec("ALTER TABLE class_tickets ADD COLUMN owner_name TEXT NOT NULL DEFAULT ''");
}
if (!db.prepare('PRAGMA table_info(class_tickets)').all().some((column) => column.name === 'checked_in_at')) {
  db.exec("ALTER TABLE class_tickets ADD COLUMN checked_in_at TEXT");
}
if (!db.prepare('PRAGMA table_info(class_tickets)').all().some((column) => column.name === 'checked_in_by')) {
  db.exec("ALTER TABLE class_tickets ADD COLUMN checked_in_by INTEGER REFERENCES users(id)");
}
const classTicketsReferenceLegacyOrders = db.pragma('foreign_key_list(class_tickets)').some((foreignKey) => foreignKey.table === 'pesanan_legacy');
const notificationsReferenceLegacyOrders = db.pragma('foreign_key_list(notifications)').some((foreignKey) => foreignKey.table === 'pesanan_legacy');
if (classTicketsReferenceLegacyOrders || notificationsReferenceLegacyOrders) {
  const repairLegacyOrderReferences = db.transaction(() => {
    if (classTicketsReferenceLegacyOrders) {
      db.exec(`
        CREATE TABLE class_tickets_repaired (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_id INTEGER NOT NULL REFERENCES pesanan(id) ON DELETE CASCADE,
          event_id INTEGER NOT NULL REFERENCES events(id),
          class_id INTEGER NOT NULL REFERENCES kelas_lomba(id),
          ticket_no INTEGER NOT NULL,
          ticket_code TEXT NOT NULL UNIQUE,
          gantangan TEXT NOT NULL,
          owner_name TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
          checked_in_at TEXT,
          checked_in_by INTEGER REFERENCES users(id),
          UNIQUE (class_id, ticket_no)
        );
        INSERT INTO class_tickets_repaired (id, order_id, event_id, class_id, ticket_no, ticket_code, gantangan, owner_name, created_at, checked_in_at, checked_in_by)
        SELECT id, order_id, event_id, class_id, ticket_no, ticket_code, gantangan, owner_name, created_at, checked_in_at, checked_in_by
        FROM class_tickets;
        DROP TABLE class_tickets;
        ALTER TABLE class_tickets_repaired RENAME TO class_tickets;
        CREATE INDEX idx_class_tickets_order ON class_tickets(order_id);
      `);
    }
    if (notificationsReferenceLegacyOrders) {
      db.exec(`
        CREATE TABLE notifications_repaired (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          order_id INTEGER REFERENCES pesanan(id) ON DELETE CASCADE,
          type TEXT NOT NULL,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        INSERT INTO notifications_repaired (id, user_id, order_id, type, title, message, is_read, created_at)
        SELECT id, user_id, order_id, type, title, message, is_read, created_at
        FROM notifications;
        DROP TABLE notifications;
        ALTER TABLE notifications_repaired RENAME TO notifications;
        CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, id DESC);
      `);
    }
  });
  repairLegacyOrderReferences();
}
db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());

const demoAccounts = [];
const initialAdminPassword = process.env.ADMIN_INITIAL_PASSWORD || 'admin12345';
demoAccounts.push({ username: 'admin', displayName: 'Panitia RMC', role: 'admin', password: initialAdminPassword });
if (process.env.BUYER_INITIAL_PASSWORD && process.env.BUYER_INITIAL_PIN) {
  demoAccounts.push({ username: 'pembeli', displayName: 'Pembeli Demo', role: 'buyer', password: process.env.BUYER_INITIAL_PASSWORD, pin: process.env.BUYER_INITIAL_PIN });
}
const findUser = db.prepare('SELECT id FROM users WHERE username = ?');
const addUser = db.prepare(`
  INSERT INTO users (username, display_name, role, password_salt, password_hash, pin_salt, pin_hash)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);
for (const account of demoAccounts) {
  const existing = findUser.get(account.username);
  if (existing) {
    if (account.role === 'admin') {
      const salt = crypto.randomBytes(16);
      const passwordHash = crypto.scryptSync(account.password, salt, 64).toString('hex');
      db.prepare('UPDATE users SET password_salt = ?, password_hash = ?, status = ? WHERE id = ?')
        .run(salt.toString('hex'), passwordHash, 'ACTIVE', existing.id);
    }
    continue;
  }
  const salt = crypto.randomBytes(16);
  const passwordHash = crypto.scryptSync(account.password, salt, 64).toString('hex');
  const pinSalt = account.pin ? crypto.randomBytes(16) : Buffer.alloc(0);
  const pinHash = account.pin ? crypto.scryptSync(account.pin, pinSalt, 64).toString('hex') : '';
  addUser.run(account.username, account.displayName, account.role, salt.toString('hex'), passwordHash, pinSalt.toString('hex'), pinHash);
}

function currentLocalDate() {
  return db.prepare("SELECT date('now', 'localtime') AS today").get().today;
}

const DEFAULT_PROOF_UPLOAD_TIMEOUT_MINUTES = 5;

function getProofUploadTimeoutMinutes() {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'order_settings'").get();
  if (!row) return DEFAULT_PROOF_UPLOAD_TIMEOUT_MINUTES;
  try {
    const value = Number(JSON.parse(row.value)?.proof_upload_timeout_minutes);
    return Number.isSafeInteger(value) && value >= 1 ? value : DEFAULT_PROOF_UPLOAD_TIMEOUT_MINUTES;
  } catch (error) {
    return DEFAULT_PROOF_UPLOAD_TIMEOUT_MINUTES;
  }
}

function currentJakartaDate() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function archiveExpiredEvents() {
  const archiveExpired = db.transaction(() => {
    db.prepare(`UPDATE events SET is_archived = 1, is_active = 0 WHERE is_archived = 0 AND event_date < date('now', 'localtime')`).run();
  });
  archiveExpired();
}

archiveExpiredEvents();

app.use(express.json({ limit: '4mb', verify: (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); } }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/payment-methods', (req, res) => {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'payment_methods'").get();
  if (!row) return res.json({ qris: { enabled: false, image: '', name: '' }, bank: { enabled: false, name: '', account_number: '', account_name: '' }, gateway: { enabled: false, name: 'Kasera', url: '' }, kasera: { enabled: false, has_api_key: false, has_webhook_secret: false } });
  try {
    const methods = JSON.parse(row.value);
    res.json({ ...methods, kasera: { enabled: Boolean(methods.kasera?.enabled), has_api_key: Boolean(methods.kasera?.api_key), has_webhook_secret: Boolean(methods.kasera?.webhook_secret) } });
  }
  catch (error) { res.status(500).json({ error: 'Konfigurasi metode pembayaran tidak valid.' }); }
});

function readPaymentMethods() {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'payment_methods'").get();
  if (!row) return {};
  try { return JSON.parse(row.value); }
  catch (error) { console.error('Konfigurasi metode pembayaran tidak valid:', error); return {}; }
}

function safeKaseraPaymentData(data) {
  const queue = [{ value: data, path: '', depth: 0 }];
  const visited = new Set();
  const paymentData = { payment_url: '', checkout_url: '', qris_url: '', qris_string: '', payment_number: '', payment_method: '', expires_at: '' };
  const urlKeys = new Set(['checkout_url', 'checkouturl', 'payment_url', 'paymenturl', 'redirect_url', 'redirecturl', 'url']);
  const qrUrlKeys = new Set(['qris_url', 'qrisurl', 'qr_url', 'qrurl', 'qr_code_url', 'qrcode_url', 'qrimageurl', 'qr_image_url', 'payment_qr_url', 'qrcode_image', 'image_url']);
  const qrStringKeys = new Set(['qris', 'qr', 'qris_string', 'qrisstring', 'qr_string', 'qrstring', 'qris_content', 'qriscontent', 'qr_content', 'qrcontent', 'qr_payload', 'qrpayload', 'qr_code', 'qrcode', 'qr_data', 'qrdata', 'payment_qr']);
  const isImageOrUrl = (value) => /^(https?:\/\/|data:image\/)/i.test(value.trim());

  while (queue.length && visited.size < 200) {
    const current = queue.shift();
    if (!current.value || typeof current.value !== 'object' || current.depth > 8 || visited.has(current.value)) continue;
    visited.add(current.value);
    const entries = Array.isArray(current.value) ? current.value.map((value, index) => [String(index), value]) : Object.entries(current.value);
    for (const [rawKey, value] of entries) {
      const key = String(rawKey).toLowerCase().replace(/[^a-z0-9_]/g, '');
      const fieldPath = current.path ? `${current.path}.${key}` : key;
      if (value && typeof value === 'object') {
        queue.push({ value, path: fieldPath, depth: current.depth + 1 });
        continue;
      }
      if (typeof value !== 'string' && typeof value !== 'number') continue;
      const text = String(value).trim();
      if (!text) continue;
      const qrContext = /(?:qr|qris)/i.test(fieldPath);
      if (urlKeys.has(key) && isImageOrUrl(text)) {
        if (!paymentData.payment_url && ['payment_url', 'paymenturl', 'redirect_url', 'redirecturl', 'url'].includes(key)) paymentData.payment_url = text;
        if (!paymentData.checkout_url && ['checkout_url', 'checkouturl', 'payment_url', 'paymenturl', 'redirect_url', 'redirecturl', 'url'].includes(key)) paymentData.checkout_url = text;
      }
      if (!paymentData.qris_url && (qrUrlKeys.has(key) || (qrStringKeys.has(key) && isImageOrUrl(text)) || (qrContext && ['url', 'image', 'image_url'].includes(key))) && isImageOrUrl(text)) paymentData.qris_url = text;
      if (!paymentData.qris_string && (qrStringKeys.has(key) || (qrContext && ['data', 'content', 'payload', 'value'].includes(key))) && !isImageOrUrl(text)) paymentData.qris_string = text;
      if (!paymentData.payment_number && ['payment_number', 'va_number', 'account_number'].includes(key)) paymentData.payment_number = text;
      if (!paymentData.payment_method && ['payment_method', 'channel'].includes(key)) paymentData.payment_method = text;
      if (!paymentData.expires_at && ['expires_at', 'expiry_at', 'expired_at'].includes(key)) paymentData.expires_at = text;
    }
  }
  return {
    ...paymentData,
    payment_url: paymentData.payment_url || paymentData.checkout_url,
    checkout_url: paymentData.checkout_url || paymentData.payment_url,
    qris_url: paymentData.qris_url || (isImageOrUrl(paymentData.qris_string) ? paymentData.qris_string : ''),
    qris_string: isImageOrUrl(paymentData.qris_string) ? '' : paymentData.qris_string
  };
}

function redactKaseraResponse(value, depth = 0) {
  if (depth > 6) return '[max depth]';
  if (Array.isArray(value)) return value.slice(0, 40).map((item) => redactKaseraResponse(item, depth + 1));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).slice(0, 80).map(([key, child]) => [
    key,
    /api.?key|secret|token|authorization|password/i.test(key) ? '[REDACTED]' : redactKaseraResponse(child, depth + 1)
  ]));
}

function summarizeKaseraResponseFields(value) {
  const fields = [];
  const queue = [{ value, path: 'response', depth: 0 }];
  const visited = new Set();
  while (queue.length && fields.length < 80) {
    const current = queue.shift();
    if (!current.value || typeof current.value !== 'object' || current.depth > 5 || visited.has(current.value)) continue;
    visited.add(current.value);
    for (const [rawKey, child] of Object.entries(current.value)) {
      const key = String(rawKey).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'field';
      const fieldPath = `${current.path}.${key}`;
      if (child && typeof child === 'object') {
        fields.push(`${fieldPath}:${Array.isArray(child) ? 'array' : 'object'}`);
        queue.push({ value: child, path: fieldPath, depth: current.depth + 1 });
      } else {
        fields.push(`${fieldPath}:${child === null ? 'null' : typeof child}`);
      }
      if (fields.length >= 80) break;
    }
  }
  return fields;
}

function parseKaseraExpiryTimestamp(value) {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim();
  const numeric = /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : NaN;
  if (Number.isFinite(numeric) && numeric > 0) return numeric < 100_000_000_000 ? numeric * 1000 : numeric;
  const timestamp = /([zZ]|[+-]\d{2}:?\d{2})$/.test(text) ? text : `${text.replace(' ', 'T')}Z`;
  const parsed = Date.parse(timestamp);
  return Number.isFinite(parsed) ? parsed : null;
}

function findKaseraOrder(payload, eventData) {
  const transaction = eventData?.transaction || payload?.transaction || {};
  const transactionId = String(transaction?.id || eventData?.transaction_id || eventData?.transactionId || eventData?.id || '');
  const externalId = String(eventData?.external_id || transaction?.external_id || payload?.external_id || '');
  const payreqId = String(eventData?.payreq_id || eventData?.payment_request_id || transaction?.payreq_id || '');
  const byTransactionId = db.prepare(`SELECT * FROM pesanan
    WHERE (? <> '' AND kasera_transaction_id = ?) OR (? <> '' AND kasera_external_id = ?) LIMIT 1`)
    .get(transactionId, transactionId, externalId, externalId);
  if (byTransactionId) return byTransactionId;
  if (payreqId) {
    const byPayreqId = db.prepare('SELECT * FROM pesanan WHERE kasera_payreq_id = ?').get(payreqId);
    if (byPayreqId) return byPayreqId;
  }

  const references = [
    eventData?.order_code, eventData?.order_number, eventData?.order_no, eventData?.order_id, eventData?.reference,
    eventData?.reference_id, eventData?.invoice_number, eventData?.external_id,
    eventData?.transaction?.order_code, eventData?.transaction?.order_id, eventData?.transaction?.reference,
    payload?.order_code, payload?.order_id, payload?.reference
  ].filter((value) => typeof value === 'string' || typeof value === 'number').map(String);
  for (const reference of references) {
    const order = db.prepare('SELECT * FROM pesanan WHERE kode_urut = ?').get(reference.trim());
    if (order) return order;
  }
  const referencedOrderId = Number(eventData?.order_id || eventData?.transaction?.order_id || payload?.order_id);
  if (Number.isSafeInteger(referencedOrderId) && referencedOrderId > 0) {
    const order = db.prepare('SELECT * FROM pesanan WHERE id = ?').get(referencedOrderId);
    if (order) return order;
  }

  const descriptions = [eventData?.description, eventData?.keterangan, eventData?.transaction?.description, payload?.description, payload?.keterangan];
  for (const value of descriptions) {
    const orderCode = String(value || '').match(/\bRMC-\d+\b/i)?.[0]?.toUpperCase();
    if (orderCode) {
      const order = db.prepare('SELECT * FROM pesanan WHERE UPPER(kode_urut) = ?').get(orderCode);
      if (order) return order;
    }
  }
  return null;
}

function kaseraPaymentIsPaid(payload, eventType = '') {
  if (String(eventType).toLowerCase() === 'payment.paid') return true;
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
  const statuses = [data?.payment_status, data?.status, data?.transaction?.payment_status, data?.transaction?.status, data?.transaction?.payment?.status, data?.payment?.status];
  return statuses.some((status) => ['dibayar', 'paid', 'settled', 'completed', 'complete', 'success', 'succeeded', 'successful', 'lunas'].includes(String(status || '').trim().toLowerCase()));
}

function kaseraPaymentIsExpired(payload, eventType = '') {
  if (String(eventType).toLowerCase() === 'payment.expired') return true;
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
  const statuses = [data?.payment_status, data?.status, data?.transaction?.payment_status, data?.transaction?.status, data?.transaction?.payment?.status, data?.payment?.status];
  return statuses.some((status) => ['expired', 'kedaluwarsa', 'kadaluarsa'].includes(String(status || '').trim().toLowerCase()));
}

function kaseraPaymentAmount(payload) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
  return data?.amount ?? data?.total_amount ?? data?.transaction?.amount ?? data?.transaction?.payment?.amount ?? data?.payment?.amount;
}

function confirmKaseraPaidOrder(orderId, amountValue, source) {
  const order = db.prepare('SELECT * FROM pesanan WHERE id = ?').get(orderId);
  if (!order) return { ignored: true, reason: 'order_not_found' };
  if (order.status_bayar === 'LUNAS') return { alreadyPaid: true, orderId: order.id };
  if (['BATAL', 'DITOLAK'].includes(order.status_bayar)) return { ignored: true, reason: 'order_closed' };
  const receivedAmount = Number(amountValue);
  if (!Number.isSafeInteger(receivedAmount) || receivedAmount !== Number(order.total_bayar)) return { ignored: true, reason: 'amount_mismatch' };

  const detailItems = JSON.parse(order.detail_items || '[]');
  const allocationItems = detailItems.map((item) => {
    const eventClass = db.prepare('SELECT id, no_urut, jenis_burung, kelas, harga, gantangan FROM kelas_lomba WHERE id = ? AND event_id = ?').get(Number(item.id), order.event_id);
    if (!eventClass || !Array.isArray(item.slots) || item.slots.length !== Number(item.quantity)) throw new Error('Data slot pesanan tidak valid.');
    return { ...eventClass, quantity: Number(item.quantity), slots: item.slots };
  });
  const tickets = allocateOrderTickets(order.id, order.event_id, allocationItems);
  db.prepare(`UPDATE pesanan SET status_bayar = 'LUNAS', payment_state = 'DISETUJUI', payment_rejection_reason = '', nomor_tiket = ?, nomor_gantangan = ? WHERE id = ? AND status_bayar <> 'LUNAS'`)
    .run(JSON.stringify(tickets), [...new Set(tickets.map((ticket) => ticket.gantangan))].join(', '), order.id);
  if (order.user_id) db.prepare(`INSERT INTO notifications (user_id, order_id, type, title, message) VALUES (?, ?, 'PAYMENT_CONFIRMED', ?, ?)`)
    .run(order.user_id, order.id, 'Pembayaran berhasil dikonfirmasi', `Pesanan ${order.kode_urut} sudah LUNAS. Nomor tiket: ${tickets.map((ticket) => ticket.ticket_code).join(', ')}`);
  writeAudit(null, 'order', order.id, 'ORDER_STATUS_CHANGED', { kode_urut: order.kode_urut, from: order.status_bayar, to: 'LUNAS', source, ticket_codes: tickets.map((ticket) => ticket.ticket_code) });
  return { paidOrderId: order.id };
}

function cancelKaseraExpiredOrder(orderId, source) {
  const order = db.prepare('SELECT * FROM pesanan WHERE id = ?').get(orderId);
  if (!order) return { ignored: true, reason: 'order_not_found' };
  if (order.metode_pembayaran !== 'kasera') return { ignored: true, reason: 'not_kasera_order' };
  if (order.status_bayar === 'LUNAS') return { ignored: true, reason: 'already_paid' };
  if (order.status_bayar === 'BATAL') return { alreadyCancelled: true, orderId: order.id };
  if (!['PENDING', 'BELUM LUNAS'].includes(order.status_bayar)) return { ignored: true, reason: 'order_closed' };
  let items;
  try { items = JSON.parse(order.detail_items || '[]'); }
  catch (error) { throw new Error('Rincian pesanan tidak valid; kuota belum dikembalikan.'); }
  if (!Array.isArray(items) || !items.length || items.some((item) => !item || !Number.isSafeInteger(Number(item.id)) || Number(item.id) < 1 || !Number.isSafeInteger(Number(item.quantity)) || Number(item.quantity) < 1)) {
    throw new Error('Rincian kuota pesanan tidak valid; kuota belum dikembalikan.');
  }
  const restoreQuota = db.prepare(`UPDATE kelas_lomba SET kuota_tersisa = MIN(kuota_total, kuota_tersisa + ?)
    WHERE id = ? AND event_id = ?`);
  for (const item of items) {
    if (restoreQuota.run(Number(item.quantity), Number(item.id), order.event_id).changes !== 1) {
      throw new Error(`Kuota kelas ${item.id} tidak dapat dikembalikan.`);
    }
  }
  const reason = 'Pembayaran Kasera kedaluwarsa';
  const refundRequired = Boolean(order.bukti_transfer || order.catatan_transfer);
  const updated = db.prepare(`UPDATE pesanan SET status_bayar = 'BATAL', nomor_gantangan = '', nomor_tiket = '[]',
    payment_state = 'KEDALUWARSA', payment_rejection_reason = ?, catatan_pembatalan = ?,
    refund_status = CASE WHEN ? = 1 THEN 'PERLU_PENGEMBALIAN' ELSE refund_status END,
    refund_updated_at = CASE WHEN ? = 1 THEN datetime('now', 'localtime') ELSE refund_updated_at END
    WHERE id = ? AND status_bayar IN ('PENDING', 'BELUM LUNAS')`)
    .run(reason, reason, refundRequired ? 1 : 0, refundRequired ? 1 : 0, order.id);
  if (!updated.changes) throw new Error('Status pesanan berubah sebelum pembatalan selesai; transaksi dibatalkan tanpa mengubah kuota.');
  db.prepare('DELETE FROM class_tickets WHERE order_id = ?').run(order.id);
  writeAudit(null, 'order', order.id, 'ORDER_CANCELLED_BY_KASERA', { kode_urut: order.kode_urut, catatan_pembatalan: reason, returned_quota: true, source });
  return { cancelledOrderId: order.id, status_bayar: 'BATAL' };
}

app.post('/api/kasera/webhook', (req, res) => {
  const secret = readPaymentMethods().kasera?.webhook_secret;
  const rawBody = req.rawBody;
  if (!secret) return res.status(200).json({ received: true, ignored: true, reason: 'webhook_secret_not_configured' });
  if (!Buffer.isBuffer(rawBody)) return res.status(400).json({ error: 'Raw body webhook tidak tersedia.' });
  const signature = String(req.get('Kasera-Signature-V1') || req.get('Kasera-Signature') || '').trim().replace(/^(sha256|v1)=/i, '');
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  let received = /^[a-f\d]{64}$/i.test(signature) ? Buffer.from(signature, 'hex') : Buffer.alloc(0);
  if (received.length !== expected.length && /^[A-Za-z\d+/]+={0,2}$/.test(signature)) {
    const base64Digest = Buffer.from(signature, 'base64');
    if (base64Digest.length === expected.length && base64Digest.toString('base64').replace(/=+$/, '') === signature.replace(/=+$/, '')) received = base64Digest;
  }
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    return res.status(401).json({ error: 'Signature webhook tidak valid.' });
  }

  const payload = req.body;
  const eventType = String(payload?.type || payload?.event || payload?.event_type || '').toLowerCase();
  const eventData = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
  const eventId = String(req.get('Kasera-Event-Id') || payload?.event_id || payload?.event?.id || crypto.createHash('sha256').update(rawBody).digest('hex')).slice(0, 200);

  try {
    const result = db.transaction(() => {
      if (db.prepare('SELECT event_id FROM kasera_webhook_events WHERE event_id = ?').get(eventId)) return { duplicate: true };
      db.prepare('INSERT INTO kasera_webhook_events (event_id, event_type) VALUES (?, ?)').run(eventId, eventType);
      const order = findKaseraOrder(payload, eventData);
      if (!order) return { ignored: true };
      if (kaseraPaymentIsPaid(payload, eventType)) {
        return confirmKaseraPaidOrder(order.id, kaseraPaymentAmount(payload), 'kasera_webhook');
      }
      if (kaseraPaymentIsExpired(payload, eventType) && ['PENDING', 'BELUM LUNAS'].includes(order.status_bayar)) {
        return cancelKaseraExpiredOrder(order.id, 'kasera_webhook');
      }
      if (eventType === 'payment.failed' && order.status_bayar !== 'LUNAS') {
        db.prepare("UPDATE pesanan SET payment_state = ? WHERE id = ? AND status_bayar NOT IN ('LUNAS', 'BATAL', 'DITOLAK')")
          .run('GAGAL', order.id);
      }
      return { accepted: true };
    })();
    if (result.paidOrderId) notifyOrderWhatsApp(result.paidOrderId, 'paid');
    if (result.cancelledOrderId) notifyOrderWhatsApp(result.cancelledOrderId, 'cancelled');
    return res.status(200).json({ received: true, ...result });
  } catch (error) {
    console.error('Gagal memproses webhook Kasera:', error);
    return res.status(200).json({ received: true, processing_error: true });
  }
});

app.get([
  '/login', '/daftar', '/beranda', '/riwayat', '/tiket', '/panduan', '/kontak', '/profil',
  '/admin/login', '/admin/beranda', '/admin/event', '/admin/tiket', '/admin/event/tambah', '/admin/rekap', '/admin/kelas', '/admin/master-data', '/admin/akun', '/admin/scanner', '/admin/log', '/admin/pengaturan'
], (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/admin/event/:id/edit', (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

function readSessionUser(req) {
  const authorization = req.headers.authorization || '';
  const cookie = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith('rmc_session='));
  const bearerToken = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const cookieToken = cookie ? decodeURIComponent(cookie.slice('rmc_session='.length)) : '';
  const token = bearerToken || cookieToken;
  if (!token) return null;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  return db.prepare(`
    SELECT u.id, u.username, u.display_name, u.no_wa, u.role
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).get(tokenHash, Date.now()) || null;
}

function requireAuth(req, res, next) {
  req.user = readSessionUser(req);
  if (!req.user) return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: 'Akses tidak diizinkan untuk akun ini.' });
    next();
  };
}

app.post('/api/auth/login', (req, res) => {
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !password) return res.status(401).json({ error: 'Username atau password tidak sesuai.' });
  if (user.status !== 'ACTIVE') return res.status(403).json({ error: 'Akun ini dinonaktifkan. Hubungi panitia.' });
  const expectedHash = Buffer.from(user.password_hash, 'hex');
  const actualHash = crypto.scryptSync(password, Buffer.from(user.password_salt, 'hex'), 64);
  if (!crypto.timingSafeEqual(expectedHash, actualHash)) return res.status(401).json({ error: 'Username atau password tidak sesuai.' });

  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, user.id, expiresAt);
  res.setHeader('Set-Cookie', `rmc_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}; Max-Age=604800`);
  res.json({ user: { id: user.id, username: user.username, display_name: user.display_name, no_wa: user.no_wa, role: user.role }, token });
});

app.post('/api/auth/pin-login', (req, res) => {
  const phone = normalizeIndonesianPhone(req.body.no_wa);
  const pin = typeof req.body.pin === 'string' ? req.body.pin.trim() : '';
  if (!/^62\d{8,13}$/.test(phone) || !/^\d{4,6}$/.test(pin)) return res.status(400).json({ error: 'Masukkan nomor HP dan PIN yang valid.' });
  const matches = db.prepare("SELECT * FROM users WHERE role = 'buyer' AND status = 'ACTIVE' AND no_wa != ''").all()
    .filter((user) => normalizeIndonesianPhone(user.no_wa) === phone);
  const user = matches.length === 1 ? matches[0] : null;
  if (!user?.pin_salt || !user.pin_hash) return res.status(401).json({ error: 'Nomor HP atau PIN tidak sesuai.' });
  const expectedHash = Buffer.from(user.pin_hash, 'hex');
  const actualHash = crypto.scryptSync(pin, Buffer.from(user.pin_salt, 'hex'), 64);
  if (expectedHash.length !== actualHash.length || !crypto.timingSafeEqual(expectedHash, actualHash)) {
    return res.status(401).json({ error: 'Nomor HP atau PIN tidak sesuai.' });
  }
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, user.id, expiresAt);
  res.setHeader('Set-Cookie', `rmc_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}; Max-Age=604800`);
  res.json({ user: { id: user.id, username: user.username, display_name: user.display_name, no_wa: user.no_wa, role: user.role }, token });
});

function normalizeIndonesianPhone(value) {
  let digits = typeof value === 'string' ? value.replace(/\D/g, '') : '';
  if (digits.startsWith('62')) digits = `62${digits.slice(2).replace(/^0/, '')}`;
  else if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else digits = `62${digits}`;
  return digits;
}

app.post('/api/auth/register', (req, res) => {
  const displayName = typeof req.body.nama_lengkap === 'string' ? req.body.nama_lengkap.trim() : '';
  const noWa = typeof req.body.no_wa === 'string' ? req.body.no_wa.trim() : '';
  const address = typeof req.body.alamat === 'string' ? req.body.alamat.trim() : '';
  const pin = typeof req.body.pin === 'string' ? req.body.pin.trim() : '';
  if (displayName.length < 2 || displayName.length > 120) return res.status(400).json({ error: 'Nama lengkap wajib diisi (2 sampai 120 karakter).' });
  if (!/^62\d{8,13}$/.test(normalizeIndonesianPhone(noWa))) return res.status(400).json({ error: 'Nomor WhatsApp tidak valid.' });
  if (address.length < 2 || address.length > 240) return res.status(400).json({ error: 'Alamat wajib diisi (maksimal 240 karakter).' });
  if (!/^\d{4,6}$/.test(pin)) return res.status(400).json({ error: 'PIN harus terdiri dari 4 sampai 6 angka.' });
  const normalizedPhone = normalizeIndonesianPhone(noWa);
  const phoneExists = db.prepare("SELECT no_wa FROM users WHERE role = 'buyer' AND no_wa != ''").all()
    .some((user) => normalizeIndonesianPhone(user.no_wa) === normalizedPhone);
  if (phoneExists) return res.status(409).json({ error: 'Nomor HP sudah terdaftar.' });

  const whatsappSettings = readWhatsAppSettings();
  const otpCode = typeof req.body.otp === 'string' ? req.body.otp.trim() : '';
  if (whatsappSettings.require_registration_otp) {
    const otp = db.prepare('SELECT * FROM registration_otps WHERE phone = ?').get(normalizedPhone);
    if (!/^\d{4}$/.test(otpCode) || !otp) return res.status(400).json({ error: 'Kode OTP 4 digit wajib diisi. Kirim OTP terlebih dahulu.' });
    if (otp.expires_at < Date.now()) {
      db.prepare('DELETE FROM registration_otps WHERE phone = ?').run(normalizedPhone);
      return res.status(400).json({ error: 'Kode OTP sudah kedaluwarsa. Kirim ulang OTP.' });
    }
    if (otp.attempts >= 5) return res.status(429).json({ error: 'Batas percobaan OTP tercapai. Kirim ulang OTP setelah jeda.' });
    const expected = crypto.createHash('sha256').update(`${normalizedPhone}:${otpCode}`).digest('hex');
    const matches = crypto.timingSafeEqual(Buffer.from(otp.code_hash, 'hex'), Buffer.from(expected, 'hex'));
    if (!matches) {
      db.prepare('UPDATE registration_otps SET attempts = attempts + 1 WHERE phone = ?').run(normalizedPhone);
      return res.status(400).json({ error: 'Kode OTP tidak sesuai.' });
    }
  }

  const username = `buyer-${crypto.randomBytes(16).toString('hex')}`;
  const passwordSalt = crypto.randomBytes(16);
  const passwordHash = crypto.scryptSync(crypto.randomBytes(32).toString('hex'), passwordSalt, 64).toString('hex');
  const pinSalt = crypto.randomBytes(16);
  const pinHash = crypto.scryptSync(pin, pinSalt, 64).toString('hex');
  const result = db.prepare(`
    INSERT INTO users (username, display_name, no_wa, address, role, password_salt, password_hash, pin_salt, pin_hash)
    VALUES (?, ?, ?, ?, 'buyer', ?, ?, ?, ?)
  `).run(username, displayName, `+${normalizedPhone}`, address, passwordSalt.toString('hex'), passwordHash, pinSalt.toString('hex'), pinHash);
  if (whatsappSettings.require_registration_otp) db.prepare('DELETE FROM registration_otps WHERE phone = ?').run(normalizedPhone);
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, result.lastInsertRowid, expiresAt);
  res.setHeader('Set-Cookie', `rmc_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}; Max-Age=604800`);
  res.status(201).json({ user: { id: Number(result.lastInsertRowid), username, display_name: displayName, no_wa: noWa, address, role: 'buyer' }, token });
});

app.get('/api/auth/registration-options', (_req, res) => {
  res.json({ require_otp: readWhatsAppSettings().require_registration_otp });
});

app.post('/api/auth/register/otp', async (req, res) => {
  const phone = normalizeIndonesianPhone(typeof req.body?.no_wa === 'string' ? req.body.no_wa : '');
  if (!/^62\d{8,13}$/.test(phone)) return res.status(400).json({ error: 'Nomor WhatsApp tidak valid.' });
  if (isBuyerPhoneRegistered(phone)) return res.status(409).json({ error: 'Nomor HP sudah terdaftar dan tidak dapat mendaftar kembali.' });
  const settings = readWhatsAppSettings();
  if (!settings.require_registration_otp) return res.status(409).json({ error: 'OTP pendaftaran sedang tidak diwajibkan.' });
  if (!settings.enabled) return res.status(503).json({ error: 'WhatsApp Gateway belum diaktifkan.' });
  const now = Date.now();
  const current = db.prepare('SELECT * FROM registration_otps WHERE phone = ?').get(phone);
  if (current && current.resend_after > now) return res.status(429).json({ error: 'Tunggu sebentar sebelum meminta OTP baru.' });
  if (current && current.window_started_at + 30 * 60 * 1000 > now && current.send_count >= 5) {
    return res.status(429).json({ error: 'Batas 5 pengiriman OTP per 30 menit tercapai. Coba lagi nanti.' });
  }
  const code = String(crypto.randomInt(1000, 10000));
  const codeHash = crypto.createHash('sha256').update(`${phone}:${code}`).digest('hex');
  const sendCount = current && current.window_started_at + 30 * 60 * 1000 > now ? current.send_count + 1 : 1;
  const windowStartedAt = sendCount === 1 ? now : current.window_started_at;
  db.prepare(`INSERT INTO registration_otps (phone, code_hash, expires_at, resend_after, window_started_at, send_count, attempts)
    VALUES (?, ?, ?, ?, ?, ?, 0) ON CONFLICT(phone) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at,
    resend_after = excluded.resend_after, window_started_at = excluded.window_started_at, send_count = excluded.send_count, attempts = 0`)
    .run(phone, codeHash, now + 5 * 60 * 1000, now + 60 * 1000, windowStartedAt, sendCount);
  const delivery = await sendWhatsAppMessage(phone, `Kode OTP pendaftaran RMC ARENA Anda: ${code}. Kode berlaku selama 5 menit. Jangan bagikan kode ini.`, 'otp', { force: true });
  if (!delivery.success) {
    db.prepare('DELETE FROM registration_otps WHERE phone = ?').run(phone);
    return res.status(502).json({ error: `OTP gagal dikirim: ${delivery.error || 'periksa konfigurasi gateway.'}` });
  }
  res.json({ success: true, retry_after_seconds: 60, expires_in_seconds: 300 });
});

app.get('/api/auth/me', (req, res) => {
  const user = readSessionUser(req);
  if (!user) return res.status(401).json({ error: 'Sesi login tidak ditemukan.' });
  res.json({ user });
});

app.post('/api/auth/logout', (req, res) => {
  const cookie = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith('rmc_session='));
  const authorization = req.headers.authorization || '';
  const bearerToken = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const cookieToken = cookie ? decodeURIComponent(cookie.slice('rmc_session='.length)) : '';
  for (const token of [bearerToken, cookieToken].filter(Boolean)) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }
  res.setHeader('Set-Cookie', `rmc_session=; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}; Max-Age=0`);
  res.json({ success: true });
});

const DEFAULT_WA_FAKTUR_TEMPLATE = `Mohon Ijin
SILAHKAN Dicek kembali FAKTUR

{EVENT}
{TANGGAL}
LOKASI : {LOKASI}
START JAM {JAM}

Rincian Kelas:
{RINCIAN_KELAS}
Total Keseluruhan: {TOTAL}

Silahkan transfer sesuai nominal yg tertera
Silahkan lakukan pembayaran
Via {BANK} - {NOMOR_REKENING}
a/n {A/N}

Bukti transfer kirim ke nomor WA ini {NOMOR_WA}
dan jika dalam 1 x 24 jam tidak konfirmasi/transfer maka pesanan anda kami anggap Batal/Hangus.

Tiket yang sudah dibeli tidak dapat ditukar dan dikembalikan dengan alasan apapun
harap konfirmasi dahulu jika pembayaran melewati batas transfer
NO GANTANGAN DI KOCOK 1 SESI SEBELUM NAIK`;

app.get('/api/wa-faktur-template', (_req, res) => {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'wa_faktur_template'").get();
  res.json({ template: row ? row.value : DEFAULT_WA_FAKTUR_TEMPLATE, default_template: DEFAULT_WA_FAKTUR_TEMPLATE });
});

app.use('/api', (req, res, next) => {
  const publicPaths = new Set([
    '/payment-methods',
    '/wa-faktur-template',
    '/app-identity',
    '/order-settings',
    '/events',
    '/kelas',
    '/nomor-berikutnya'
  ]);
  if (publicPaths.has(req.path)) return next();
  return requireAuth(req, res, next);
});
app.post('/api/pesanan/:id/kasera-check', requireRole('buyer', 'admin'), async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId < 1) return res.status(400).json({ error: 'ID pesanan tidak valid.' });
  const order = req.user.role === 'admin'
    ? db.prepare('SELECT id, user_id, kode_urut, total_bayar, status_bayar, metode_pembayaran, kasera_transaction_id, kasera_external_id FROM pesanan WHERE id = ?').get(orderId)
    : db.prepare('SELECT id, user_id, kode_urut, total_bayar, status_bayar, metode_pembayaran, kasera_transaction_id, kasera_external_id FROM pesanan WHERE id = ? AND user_id = ?').get(orderId, req.user.id);
  if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
  if (order.metode_pembayaran !== 'kasera') return res.status(409).json({ error: 'Pesanan ini tidak menggunakan Kasera Pay.' });
  if (order.status_bayar === 'LUNAS') return res.json({ success: true, status_bayar: 'LUNAS', already_paid: true });
  if (order.status_bayar !== 'PENDING') return res.status(409).json({ error: `Pengecekan hanya tersedia untuk pesanan PENDING. Status saat ini: ${order.status_bayar}.` });
  const transactionId = order.kasera_transaction_id || order.kasera_external_id;
  if (!transactionId) return res.status(409).json({ error: 'ID transaksi Kasera belum tersimpan untuk pesanan ini.' });
  const apiKey = readPaymentMethods().kasera?.api_key;
  if (!apiKey) return res.status(503).json({ error: 'API Key Kasera belum dikonfigurasi.' });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`https://pay.kasera.id/v1/transactions/${encodeURIComponent(transactionId)}`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: controller.signal
    });
    const responseText = await response.text();
    let responseBody;
    try { responseBody = JSON.parse(responseText); }
    catch (error) { responseBody = null; }
    console.info(`Field respons Kasera untuk pesanan ${orderCode}:`, summarizeKaseraResponseFields(responseBody).join(', ') || (responseBody === null ? 'response:text' : 'response:empty'));
    if (!response.ok) {
      const detail = describeKaseraError(responseBody, responseText);
      console.error(`Kasera status check HTTP ${response.status} untuk ${order.kode_urut}:`, detail || '(tanpa detail respons)');
      return res.status(502).json({ error: `Kasera merespons HTTP ${response.status}.${detail ? ` Detail: ${detail}` : ''}` });
    }
    const transaction = responseBody?.data || responseBody?.result || responseBody;
    if (kaseraPaymentIsPaid(transaction)) {
      const result = db.transaction(() => confirmKaseraPaidOrder(order.id, kaseraPaymentAmount(transaction), 'kasera_status_check'))();
      if (result.paidOrderId) notifyOrderWhatsApp(result.paidOrderId, 'paid');
      if (result.ignored) return res.status(409).json({ error: 'Status pembayaran diterima, tetapi nominal respons Kasera tidak cocok dengan pesanan.', reason: result.reason });
      return res.json({ success: true, status_bayar: 'LUNAS', synced: Boolean(result.paidOrderId), already_paid: Boolean(result.alreadyPaid) });
    }
    const status = String(transaction?.payment_status || transaction?.status || transaction?.transaction?.status || 'Belum dibayar');
    if (kaseraPaymentIsExpired(transaction)) {
      const result = db.transaction(() => cancelKaseraExpiredOrder(order.id, 'kasera_status_check'))();
      if (result.cancelledOrderId) notifyOrderWhatsApp(result.cancelledOrderId, 'cancelled');
      const currentStatus = db.prepare('SELECT status_bayar FROM pesanan WHERE id = ?').get(order.id)?.status_bayar || order.status_bayar;
      return res.json({ success: true, status_bayar: currentStatus, kasera_status: status, cancelled: Boolean(result.cancelledOrderId || result.alreadyCancelled) });
    }
    return res.json({ success: true, status_bayar: order.status_bayar, kasera_status: status, synced: false });
  } catch (error) {
    const reason = error.name === 'AbortError' ? 'Waktu koneksi ke Kasera habis.' : error.message;
    console.error(`Gagal mengecek status Kasera untuk ${order.kode_urut}:`, reason);
    return res.status(502).json({ error: `Status Kasera gagal diperiksa: ${reason}` });
  } finally {
    clearTimeout(timeout);
  }
});


const defaultWhatsAppSettings = {
  enabled: false,
  provider: 'railway',
  endpoint_url: 'https://gateway-production-a1168195.up.railway.app/api/send-message',
  token: '',
  require_registration_otp: false,
  events: { order_created: true, paid: true, rejected: true, cancelled: true, refund_requested: true, refund_processed: true }
};

function readWhatsAppSettings() {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'whatsapp_gateway'").get();
  if (!row) return structuredClone(defaultWhatsAppSettings);
  try {
    const saved = JSON.parse(row.value);
    return { ...structuredClone(defaultWhatsAppSettings), ...saved, events: { ...defaultWhatsAppSettings.events, ...(saved.events || {}) } };
  } catch (error) {
    console.error('Konfigurasi WhatsApp Gateway tidak valid:', error);
    return structuredClone(defaultWhatsAppSettings);
  }
}

function saveWhatsAppLog(phone, eventType, status, message, response = '') {
  db.prepare('INSERT INTO whatsapp_logs (phone, event_type, status, message, response) VALUES (?, ?, ?, ?, ?)')
    .run(String(phone || '').slice(0, 40), String(eventType || '').slice(0, 80), status, eventType === 'otp' ? '[Kode OTP disembunyikan]' : String(message || '').slice(0, 4000), String(response || '').slice(0, 1000));
}

async function sendWhatsAppMessage(phoneValue, message, eventType, options = {}) {
  const settings = readWhatsAppSettings();
  const phone = normalizeIndonesianPhone(String(phoneValue || ''));
  if (!options.force && (!settings.enabled || !settings.events[eventType])) return { success: false, skipped: true };
  if (!settings.enabled && !options.force) return { success: false, error: 'WhatsApp Gateway sedang nonaktif.' };
  if (!/^62\d{8,13}$/.test(phone)) return { success: false, error: 'Nomor WhatsApp penerima tidak valid.' };
  let endpoint;
  try { endpoint = new URL(settings.endpoint_url); }
  catch (error) { saveWhatsAppLog(phone, eventType, 'FAILED', message, 'Endpoint URL tidak valid.'); return { success: false, error: 'Endpoint URL WhatsApp tidak valid.' }; }
  if (!['https:', 'http:'].includes(endpoint.protocol)) return { success: false, error: 'Protokol endpoint WhatsApp tidak didukung.' };

  const provider = ['railway', 'fonnte', 'custom'].includes(settings.provider) ? settings.provider : 'custom';
  const headers = { 'Content-Type': 'application/json' };
  let payload;
  if (provider === 'fonnte') {
    headers.Authorization = settings.token;
    payload = { target: phone, message };
  } else {
    if (settings.token) headers.Authorization = `Bearer ${settings.token}`;
    payload = provider === 'railway' ? { number: phone, message } : { to: phone, message };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(payload), signal: controller.signal });
    const responseText = (await response.text()).slice(0, 1000);
    const ok = response.ok;
    saveWhatsAppLog(phone, eventType, ok ? 'SUCCESS' : 'FAILED', message, `${response.status} ${responseText}`);
    return ok ? { success: true } : { success: false, error: `Gateway merespons HTTP ${response.status}.` };
  } catch (error) {
    const reason = error.name === 'AbortError' ? 'Waktu koneksi ke gateway habis.' : error.message;
    saveWhatsAppLog(phone, eventType, 'FAILED', message, reason);
    return { success: false, error: reason };
  } finally {
    clearTimeout(timeout);
  }
}

function notifyWhatsApp(phone, message, eventType) {
  sendWhatsAppMessage(phone, message, eventType).catch((error) => console.error('Notifikasi WhatsApp gagal:', error));
}

function isBuyerPhoneRegistered(phone) {
  return db.prepare("SELECT no_wa FROM users WHERE role = 'buyer' AND no_wa != ''").all()
    .some((user) => normalizeIndonesianPhone(user.no_wa) === phone);
}

function notifyOrderWhatsApp(orderId, eventType, extra = {}) {
  const order = db.prepare(`SELECT p.*, e.title AS event_title FROM pesanan p LEFT JOIN events e ON e.id = p.event_id WHERE p.id = ?`).get(orderId);
  if (!order) return;
  const items = JSON.parse(order.detail_items || '[]');
  const classes = items.map((item) => `${item.jenis_burung} / ${item.kelas} (${item.gantangan}) x ${item.quantity}`).join('\n');
  const lines = [`RMC ARENA | ${order.event_title || 'Pesanan'}`, `Pesanan: ${order.kode_urut}`, `Nama: ${order.nama_pemesan}`, `Rincian:\n${classes}`, `Jumlah: ${order.total_tiket} tiket`, `Total: Rp${new Intl.NumberFormat('id-ID').format(order.total_bayar)}`];
  let message = '';
  if (eventType === 'order_created') {
    if (order.metode_pembayaran === 'kasera') {
      message = [...lines, 'Status: MENUNGGU PEMBAYARAN', order.kasera_checkout_url ? `Bayar melalui: ${order.kasera_checkout_url}` : 'Pembayaran diproses otomatis oleh Kasera Pay.'].join('\n');
    } else {
      const proofTimeoutMinutes = getProofUploadTimeoutMinutes();
      message = [...lines, 'Status: MENUNGGU PEMBAYARAN', `Silakan unggah bukti transfer dalam ${proofTimeoutMinutes} menit agar pesanan tidak dibatalkan otomatis.`].join('\n');
    }
  } else if (eventType === 'paid') {
    let tickets = [];
    try { tickets = JSON.parse(order.nomor_tiket || '[]'); } catch (error) { console.error('Kode tiket tidak valid:', error); }
    const appUrl = String(process.env.PUBLIC_APP_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '')).replace(/\/$/, '');
    const ticketLines = tickets.map((ticket) => `${ticket.owner_name || order.nama_pemesan}: ${ticket.ticket_code}\nQR: https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(ticket.ticket_code)}`);
    message = [...lines, 'Status: LUNAS', appUrl ? `Invoice dan tiket: ${appUrl}/riwayat` : 'Invoice tersedia di menu Riwayat pada aplikasi.', 'Kode/barcode tiket:', ...ticketLines].join('\n');
  } else if (eventType === 'rejected') {
    message = [...lines, 'Status: DITOLAK', `Alasan: ${extra.reason || order.payment_rejection_reason || 'Pembayaran tidak dapat diverifikasi.'}`, 'Silakan hubungi panitia jika memerlukan bantuan.'].join('\n');
  } else if (eventType === 'cancelled') {
    message = [...lines, 'Status: BATAL', `Alasan: ${extra.reason || order.catatan_pembatalan || 'Pesanan dibatalkan.'}`, order.refund_status === 'PERLU_PENGEMBALIAN' ? 'Bukti transfer tercatat. Silakan ajukan pengembalian melalui menu Riwayat.' : ''].filter(Boolean).join('\n');
  } else if (eventType === 'refund_requested') {
    message = [...lines, 'Status pengembalian: PENGAJUAN DITERIMA', 'Panitia akan memproses pengembalian dana dan mengabari Anda saat status berubah.'].join('\n');
  } else if (eventType === 'refund_processed') {
    const text = order.refund_status === 'DIBAYARKAN' ? 'Pengembalian dana telah selesai diproses.' : `Status pengembalian dana: ${order.refund_status}.`;
    message = [...lines, text, order.refund_admin_note ? `Catatan panitia: ${order.refund_admin_note}` : ''].filter(Boolean).join('\n');
  }
  if (message) notifyWhatsApp(order.no_wa, message, eventType);
}

app.get('/api/admin/whatsapp-settings', requireRole('admin'), (_req, res) => {
  const settings = readWhatsAppSettings();
  res.json({ ...settings, has_token: Boolean(settings.token), token: '' });
});

app.put('/api/admin/whatsapp-settings', requireRole('admin'), (req, res) => {
  const current = readWhatsAppSettings();
  const provider = ['railway', 'fonnte', 'custom'].includes(req.body?.provider) ? req.body.provider : '';
  const endpointUrl = typeof req.body?.endpoint_url === 'string' ? req.body.endpoint_url.trim() : '';
  const tokenInput = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!provider) return res.status(400).json({ error: 'Provider WhatsApp tidak valid.' });
  if (endpointUrl.length > 1000) return res.status(400).json({ error: 'Endpoint URL terlalu panjang.' });
  try {
    const endpoint = new URL(endpointUrl);
    if (!['https:', 'http:'].includes(endpoint.protocol)) throw new Error('protocol');
  } catch (error) { return res.status(400).json({ error: 'Masukkan Endpoint URL HTTP/HTTPS yang valid.' }); }
  if (tokenInput.length > 500) return res.status(400).json({ error: 'Token/API Key terlalu panjang.' });
  const events = {};
  for (const key of Object.keys(defaultWhatsAppSettings.events)) events[key] = Boolean(req.body?.events?.[key]);
  const settings = {
    enabled: Boolean(req.body?.enabled), provider, endpoint_url: endpointUrl,
    token: tokenInput || current.token,
    require_registration_otp: Boolean(req.body?.require_registration_otp), events
  };
  if (settings.require_registration_otp && !settings.enabled) return res.status(400).json({ error: 'Aktifkan WhatsApp Gateway sebelum mewajibkan OTP pendaftaran.' });
  db.prepare(`INSERT INTO app_settings (key, value, updated_at) VALUES ('whatsapp_gateway', ?, datetime('now', 'localtime'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(JSON.stringify(settings));
  res.json({ ...settings, has_token: Boolean(settings.token), token: '' });
});

app.post('/api/admin/whatsapp-test', requireRole('admin'), async (req, res) => {
  const phone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const result = await sendWhatsAppMessage(phone, 'Test WhatsApp Gateway RMC ARENA berhasil.', 'test', { force: true });
  if (!result.success) return res.status(502).json({ error: result.error || 'Pesan test gagal dikirim.' });
  res.json({ success: true });
});

app.get('/api/admin/whatsapp-logs', requireRole('admin'), (_req, res) => {
  res.json(db.prepare('SELECT id, phone, event_type, status, message, response, created_at FROM whatsapp_logs ORDER BY id DESC LIMIT 50').all());
});

app.put('/api/admin/wa-faktur-template', requireRole('admin'), (req, res) => {
  const template = typeof req.body?.template === 'string' ? req.body.template.trim() : '';
  if (!template) return res.status(400).json({ error: 'Template teks WA Faktur tidak boleh kosong.' });
  if (template.length > 10000) return res.status(400).json({ error: 'Template teks WA Faktur maksimal 10.000 karakter.' });
  db.prepare(`
    INSERT INTO app_settings (key, value, updated_at) VALUES ('wa_faktur_template', ?, datetime('now', 'localtime'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(template);
  res.json({ template, default_template: DEFAULT_WA_FAKTUR_TEMPLATE });
});

app.get('/api/app-identity', (_req, res) => {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'app_identity'").get();
  if (!row) return res.json(null);
  try { res.json(JSON.parse(row.value)); }
  catch (error) { res.status(500).json({ error: 'Konfigurasi identitas aplikasi tidak valid.' }); }
});

app.put('/api/admin/app-identity', requireRole('admin'), (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Data identitas aplikasi tidak valid.' });
  }
  if (typeof req.body.wa !== 'string' || req.body.wa.length > 40) {
    return res.status(400).json({ error: 'Nomor WA admin tidak valid.' });
  }
  const identity = req.body;
  db.prepare(`
    INSERT INTO app_settings (key, value, updated_at) VALUES ('app_identity', ?, datetime('now', 'localtime'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(JSON.stringify(identity));
  res.json(identity);
});

app.put('/api/admin/payment-methods', requireRole('admin'), (req, res) => {
  const currentMethods = readPaymentMethods();
  const apiKeyInput = typeof req.body.kasera?.api_key === 'string' ? req.body.kasera.api_key.trim() : '';
  const webhookSecretInput = typeof req.body.kasera?.webhook_secret === 'string' ? req.body.kasera.webhook_secret.trim() : '';
  if (apiKeyInput && !/^kp_(test|live)_[A-Za-z0-9_-]+$/.test(apiKeyInput)) return res.status(400).json({ error: 'API Key Kasera harus menggunakan format kp_test_... atau kp_live_... .' });
  if (req.body.kasera?.enabled && !(apiKeyInput || currentMethods.kasera?.api_key) || req.body.kasera?.enabled && !(webhookSecretInput || currentMethods.kasera?.webhook_secret)) {
    return res.status(400).json({ error: 'API Key dan Webhook Secret Kasera wajib diisi sebelum metode diaktifkan.' });
  }
  const methods = {
    qris: { enabled: Boolean(req.body.qris?.enabled), image: typeof req.body.qris?.image === 'string' ? req.body.qris.image : '', name: typeof req.body.qris?.name === 'string' ? req.body.qris.name.trim() : '' },
    bank: { enabled: Boolean(req.body.bank?.enabled), name: typeof req.body.bank?.name === 'string' ? req.body.bank.name.trim() : '', account_number: typeof req.body.bank?.account_number === 'string' ? req.body.bank.account_number.trim() : '', account_name: typeof req.body.bank?.account_name === 'string' ? req.body.bank.account_name.trim() : '' },
    gateway: { enabled: Boolean(req.body.gateway?.enabled), name: typeof req.body.gateway?.name === 'string' ? req.body.gateway.name.trim() : 'Kasera', url: typeof req.body.gateway?.url === 'string' ? req.body.gateway.url.trim() : '' },
    kasera: {
      enabled: Boolean(req.body.kasera?.enabled),
      api_key: apiKeyInput || currentMethods.kasera?.api_key || '',
      webhook_secret: webhookSecretInput || currentMethods.kasera?.webhook_secret || ''
    }
  };
  db.prepare(`
    INSERT INTO app_settings (key, value, updated_at) VALUES ('payment_methods', ?, datetime('now', 'localtime'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(JSON.stringify(methods));
  res.json({ ...methods, kasera: { enabled: methods.kasera.enabled, has_api_key: Boolean(methods.kasera.api_key), has_webhook_secret: Boolean(methods.kasera.webhook_secret) } });
});

app.get('/api/order-settings', (_req, res) => {
  res.json({ proof_upload_timeout_minutes: getProofUploadTimeoutMinutes() });
});

app.put('/api/admin/order-settings', requireRole('admin'), (req, res) => {
  const rawValue = req.body?.proof_upload_timeout_minutes;
  const timeoutMinutes = rawValue === '' || rawValue === null || rawValue === undefined
    ? DEFAULT_PROOF_UPLOAD_TIMEOUT_MINUTES
    : Number(rawValue);
  if (!Number.isSafeInteger(timeoutMinutes) || timeoutMinutes < 1 || timeoutMinutes > 10080) {
    return res.status(400).json({ error: 'Batas waktu upload harus berupa angka bulat minimal 1 menit.' });
  }
  const settings = { proof_upload_timeout_minutes: timeoutMinutes };
  db.prepare(`INSERT INTO app_settings (key, value, updated_at) VALUES ('order_settings', ?, datetime('now', 'localtime'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(JSON.stringify(settings));
  res.json(settings);
});

function writeAudit(req, entityType, entityId, action, details = {}) {
  db.prepare(`
    INSERT INTO audit_logs (actor_user_id, entity_type, entity_id, action, details)
    VALUES (?, ?, ?, ?, ?)
  `).run(req?.user?.id || null, entityType, entityId || null, action, JSON.stringify(details));
}

const masterDataCategories = {
  bird: { label: 'jenis burung', column: 'jenis_burung', maxLength: 80 },
  class: { label: 'nama kelas', column: 'kelas', maxLength: 80 },
  gantangan: { label: 'gantangan', column: 'gantangan', maxLength: 30 }
};

app.get('/api/admin/master-data', requireRole('admin'), (_req, res) => {
  const masterData = {};
  for (const category of Object.keys(masterDataCategories)) {
    masterData[category] = db.prepare('SELECT id, name FROM master_data WHERE category = ? ORDER BY name COLLATE NOCASE').all(category);
  }
  res.json(masterData);
});

app.post('/api/admin/master-data/:category', requireRole('admin'), (req, res) => {
  const category = masterDataCategories[req.params.category];
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!category) return res.status(404).json({ error: 'Kategori Master Data tidak ditemukan.' });
  if (!name || name.length > category.maxLength) return res.status(400).json({ error: `Isi ${category.label} maksimal ${category.maxLength} karakter.` });
  try {
    const result = db.prepare('INSERT INTO master_data (category, name) VALUES (?, ?)').run(req.params.category, name);
    writeAudit(req, 'master_data', result.lastInsertRowid, 'MASTER_DATA_CREATED', { category: req.params.category, name });
    res.status(201).json(db.prepare('SELECT id, name FROM master_data WHERE id = ?').get(result.lastInsertRowid));
  } catch {
    res.status(409).json({ error: 'Data tersebut sudah ada di kategori ini.' });
  }
});

app.patch('/api/admin/master-data/:category/:id', requireRole('admin'), (req, res) => {
  const category = masterDataCategories[req.params.category];
  const id = Number(req.params.id);
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!category) return res.status(404).json({ error: 'Kategori Master Data tidak ditemukan.' });
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'ID Master Data tidak valid.' });
  if (!name || name.length > category.maxLength) return res.status(400).json({ error: `Isi ${category.label} maksimal ${category.maxLength} karakter.` });
  const current = db.prepare('SELECT id, category, name FROM master_data WHERE id = ? AND category = ?').get(id, req.params.category);
  if (!current) return res.status(404).json({ error: 'Data Master Data tidak ditemukan.' });
  if (db.prepare('SELECT id FROM master_data WHERE category = ? AND name = ? AND id != ?').get(req.params.category, name, id)) {
    return res.status(409).json({ error: 'Data tersebut sudah ada di kategori ini.' });
  }
  const update = db.transaction(() => {
    db.prepare('UPDATE master_data SET name = ? WHERE id = ?').run(name, id);
    db.prepare(`UPDATE kelas_lomba SET ${category.column} = ? WHERE ${category.column} = ? COLLATE NOCASE`).run(name, current.name);
    writeAudit(req, 'master_data', id, 'MASTER_DATA_UPDATED', { category: req.params.category, before: current.name, after: name });
  });
  update();
  res.json(db.prepare('SELECT id, name FROM master_data WHERE id = ?').get(id));
});

function deleteMasterDataItems(req, res, categoryKey, rawIds) {
  const category = masterDataCategories[categoryKey];
  if (!category) return res.status(404).json({ error: 'Kategori Master Data tidak ditemukan.' });
  if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 500) return res.status(400).json({ error: 'Pilih setidaknya satu data.' });
  const ids = [...new Set(rawIds.map(Number))];
  if (ids.some((id) => !Number.isSafeInteger(id) || id < 1)) return res.status(400).json({ error: 'Daftar ID tidak valid.' });
  const placeholders = ids.map(() => '?').join(',');
  const items = db.prepare(`SELECT id, name FROM master_data WHERE category = ? AND id IN (${placeholders})`).all(categoryKey, ...ids);
  if (items.length !== ids.length) return res.status(404).json({ error: 'Sebagian data Master Data tidak ditemukan.' });
  const usedItems = items.filter((item) => db.prepare(`SELECT COUNT(*) AS count FROM kelas_lomba WHERE ${category.column} = ? COLLATE NOCASE`).get(item.name).count > 0);
  if (usedItems.length) return res.status(409).json({ error: `Data masih digunakan oleh kelas event: ${usedItems.map((item) => item.name).join(', ')}.` });
  const remove = db.transaction(() => {
    db.prepare(`DELETE FROM master_data WHERE category = ? AND id IN (${placeholders})`).run(categoryKey, ...ids);
    for (const item of items) writeAudit(req, 'master_data', item.id, 'MASTER_DATA_DELETED', { category: categoryKey, name: item.name });
  });
  remove();
  res.json({ deleted: items.length });
}

app.delete('/api/admin/master-data/:category', requireRole('admin'), (req, res) => deleteMasterDataItems(req, res, req.params.category, req.body.ids));
app.delete('/api/admin/master-data/:category/:id', requireRole('admin'), (req, res) => deleteMasterDataItems(req, res, req.params.category, [req.params.id]));

app.get('/api/auth/profile', requireRole('buyer'), (req, res) => {
  const profile = db.prepare('SELECT username, display_name, no_wa, address, photo_data, pin_hash FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: { ...req.user, ...profile, has_pin: Boolean(profile.pin_hash) } });
});

app.patch('/api/auth/profile', requireRole('buyer'), (req, res) => {
  const displayName = typeof req.body.nama_lengkap === 'string' ? req.body.nama_lengkap.trim() : '';
  const username = typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const noWa = typeof req.body.no_wa === 'string' ? req.body.no_wa.trim() : '';
  const address = typeof req.body.alamat === 'string' ? req.body.alamat.trim() : null;
  const photoData = typeof req.body.foto_data === 'string' ? req.body.foto_data : '';
  const pin = typeof req.body.pin === 'string' ? req.body.pin.trim() : '';
  if (displayName.length < 2 || displayName.length > 120) return res.status(400).json({ error: 'Nama lengkap wajib diisi (2 sampai 120 karakter).' });
  if (username && (!/^[a-z0-9._-]{3,120}$/i.test(username) || db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(username, req.user.id))) return res.status(409).json({ error: 'Username tidak valid atau sudah digunakan akun lain.' });
  if (!/^\+?[0-9 ()-]{8,24}$/.test(noWa)) return res.status(400).json({ error: 'Nomor WhatsApp tidak valid.' });
  if (address !== null && address.length > 240) return res.status(400).json({ error: 'Alamat maksimal 240 karakter.' });
  if (photoData && (photoData.length > 1_400_000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photoData))) {
    return res.status(400).json({ error: 'Foto profil harus JPG, PNG, atau WebP maksimal 1 MB.' });
  }
  if (pin && !/^\d{4,6}$/.test(pin)) return res.status(400).json({ error: 'PIN harus terdiri dari 4 sampai 6 angka.' });
  const existing = db.prepare('SELECT address, photo_data, pin_salt, pin_hash FROM users WHERE id = ?').get(req.user.id);
  const nextAddress = address ?? existing.address;
  const nextPhoto = photoData || existing.photo_data;
  let pinSalt = existing.pin_salt;
  let pinHash = existing.pin_hash;
  if (pin) {
    const salt = crypto.randomBytes(16);
    pinSalt = salt.toString('hex');
    pinHash = crypto.scryptSync(pin, salt, 64).toString('hex');
  }
  db.prepare(`UPDATE users SET ${username ? 'username = ?, ' : ''}display_name = ?, no_wa = ?, address = ?, photo_data = ?, pin_salt = ?, pin_hash = ? WHERE id = ?`)
    .run(...(username ? [username] : []), displayName, noWa, nextAddress, nextPhoto, pinSalt, pinHash, req.user.id);
  writeAudit(req, 'user', req.user.id, 'PROFILE_UPDATED', { changed_photo: Boolean(photoData), changed_pin: Boolean(pin) });
  res.json({ user: { ...req.user, username: username || req.user.username, display_name: displayName, no_wa: noWa, address: nextAddress, photo_data: nextPhoto, has_pin: Boolean(pinHash) } });
});

app.get('/api/notifikasi', requireRole('buyer'), (req, res) => {
  const notifications = db.prepare(`
    SELECT id, order_id, type, title, message, is_read, created_at
    FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50
  `).all(req.user.id);
  const unread = db.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user.id).count;
  res.json({ notifications, unread_count: unread });
});

app.patch('/api/notifikasi/:id/read', requireRole('buyer'), (req, res) => {
  const result = db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Notifikasi tidak ditemukan.' });
  res.json({ success: true });
});
app.patch('/api/notifikasi/read-all', requireRole('buyer'), (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ success: true });
});
app.delete('/api/notifikasi', requireRole('buyer'), (req, res) => {
  db.prepare('DELETE FROM notifications WHERE user_id = ?').run(req.user.id);
  res.json({ success: true });
});

app.patch('/api/auth/password', requireRole('buyer'), (req, res) => {
  const currentPassword = typeof req.body.password_sekarang === 'string' ? req.body.password_sekarang : '';
  const newPassword = typeof req.body.password_baru === 'string' ? req.body.password_baru : '';
  if (newPassword.length < 8 || newPassword.length > 128) return res.status(400).json({ error: 'Kata sandi baru harus 8 sampai 128 karakter.' });
  const user = db.prepare('SELECT password_salt, password_hash FROM users WHERE id = ?').get(req.user.id);
  const currentHash = crypto.scryptSync(currentPassword, Buffer.from(user.password_salt, 'hex'), 64);
  if (!crypto.timingSafeEqual(Buffer.from(user.password_hash, 'hex'), currentHash)) return res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
  const salt = crypto.randomBytes(16);
  const passwordHash = crypto.scryptSync(newPassword, salt, 64).toString('hex');
  db.prepare('UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?').run(salt.toString('hex'), passwordHash, req.user.id);
  writeAudit(req, 'user', req.user.id, 'PASSWORD_CHANGED');
  res.json({ success: true });
});

app.get('/api/admin/users', requireRole('admin'), (_req, res) => {
  res.json(db.prepare(`
    SELECT id, username, display_name, no_wa, status, created_at
    FROM users WHERE role = 'buyer' ORDER BY created_at DESC
  `).all());
});

app.get('/api/admin/notifikasi', requireRole('admin'), (_req, res) => {
  const rows = db.prepare(`
    SELECT l.id, l.entity_type, l.entity_id, l.action, l.details, l.created_at
    FROM audit_logs l
    WHERE (l.entity_type = 'order' AND l.action IN ('ORDER_CREATED', 'ORDER_PROOF_SUBMITTED', 'ORDER_STATUS_CHANGED', 'ORDER_DELETED'))
       OR (l.entity_type = 'event' AND l.action IN ('EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_DUPLICATED'))
    ORDER BY l.id DESC LIMIT 40
  `).all();
  const notifications = rows.map((row) => {
    const details = JSON.parse(row.details);
    const code = details.kode_urut ? ` ${details.kode_urut}` : '';
    let title = 'Aktivitas baru';
    let message = `${row.entity_type} ${row.action.replaceAll('_', ' ').toLowerCase()}.`;
    if (row.action === 'ORDER_CREATED') {
      title = 'Pesanan baru masuk';
      message = `Pesanan${code} sebesar Rp${new Intl.NumberFormat('id-ID').format(details.total_bayar || 0)} menunggu pembayaran.`;
    } else if (row.action === 'ORDER_PROOF_SUBMITTED') {
      title = 'Bukti pembayaran masuk';
      message = `Bukti atau catatan transfer telah dikirim untuk pesanan${code}.`;
    } else if (row.action === 'ORDER_STATUS_CHANGED') {
      title = details.to === 'LUNAS' ? 'Pembayaran dikonfirmasi' : ['BATAL', 'DITOLAK'].includes(details.to) ? 'Pesanan ditolak atau dibatalkan' : 'Status pesanan berubah';
      message = `Pesanan${code} sekarang berstatus ${details.to || 'diperbarui'}.`;
    } else if (row.action === 'ORDER_DELETED') {
      title = 'Pesanan dihapus';
      message = `Pesanan${code} telah dihapus oleh panitia.`;
    } else if (row.action.startsWith('EVENT_')) {
      title = 'Aktivitas event';
      message = `${details.title || 'Event'} ${row.action === 'EVENT_CREATED' ? 'ditambahkan' : row.action === 'EVENT_UPDATED' ? 'diperbarui' : 'diduplikasi'}.`;
    }
    return { id: row.id, type: row.action, title, message, created_at: row.created_at, entity_type: row.entity_type, entity_id: row.entity_id, order_code: details.kode_urut || '', event_title: details.title || details.after?.title || '' };
  });
  res.json({ notifications });
});

app.patch('/api/admin/profile', requireRole('admin'), (req, res) => {
  const displayName = typeof req.body.nama_lengkap === 'string' ? req.body.nama_lengkap.trim() : '';
  const currentPassword = typeof req.body.password_sekarang === 'string' ? req.body.password_sekarang : '';
  const newPassword = typeof req.body.password_baru === 'string' ? req.body.password_baru : '';
  if (displayName.length < 2 || displayName.length > 120) return res.status(400).json({ error: 'Nama wajib diisi (2 sampai 120 karakter).' });
  if (newPassword && (newPassword.length < 8 || newPassword.length > 128)) return res.status(400).json({ error: 'Kata sandi baru harus 8 sampai 128 karakter.' });
  const user = db.prepare("SELECT password_salt, password_hash FROM users WHERE id = ? AND role = 'admin'").get(req.user.id);
  if (newPassword) {
    const currentHash = crypto.scryptSync(currentPassword, Buffer.from(user.password_salt, 'hex'), 64);
    if (!crypto.timingSafeEqual(Buffer.from(user.password_hash, 'hex'), currentHash)) return res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(newPassword, salt, 64).toString('hex');
    db.prepare('UPDATE users SET display_name = ?, password_salt = ?, password_hash = ? WHERE id = ?').run(displayName, salt.toString('hex'), hash, req.user.id);
  } else {
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(displayName, req.user.id);
  }
  writeAudit(req, 'user', req.user.id, 'ADMIN_PROFILE_UPDATED', { changed_password: Boolean(newPassword) });
  res.json({ user: { ...req.user, display_name: displayName } });
});

app.get('/api/admin/notifikasi', requireRole('admin'), (_req, res) => {
  const rows = db.prepare(`
    SELECT l.id, l.entity_type, l.entity_id, l.action, l.details, l.created_at, u.display_name AS actor_name
    FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_user_id
    WHERE (l.entity_type = 'order' AND l.action IN ('ORDER_CREATED', 'ORDER_PROOF_SUBMITTED', 'ORDER_STATUS_CHANGED', 'ORDER_DELETED'))
       OR (l.entity_type = 'event' AND l.action IN ('EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_DUPLICATED'))
    ORDER BY l.id DESC LIMIT 40
  `).all();
  const notifications = rows.map((row) => {
    const details = JSON.parse(row.details);
    const code = details.kode_urut ? ` ${details.kode_urut}` : '';
    let title = 'Aktivitas baru';
    let message = `${row.entity_type} ${row.action.replaceAll('_', ' ').toLowerCase()}.`;
    if (row.action === 'ORDER_CREATED') {
      title = 'Pesanan baru masuk';
      message = `Pesanan${code} sebesar Rp${new Intl.NumberFormat('id-ID').format(details.total_bayar || 0)} menunggu pembayaran.`;
    } else if (row.action === 'ORDER_PROOF_SUBMITTED') {
      title = 'Bukti pembayaran masuk';
      message = `Pembeli mengirim bukti atau catatan transfer untuk pesanan${code}.`;
    } else if (row.action === 'ORDER_STATUS_CHANGED') {
      title = details.to === 'LUNAS' ? 'Pembayaran dikonfirmasi' : ['BATAL', 'DITOLAK'].includes(details.to) ? 'Pesanan ditolak atau dibatalkan' : 'Status pesanan berubah';
      message = `Pesanan${code} sekarang berstatus ${details.to || 'diperbarui'}.`;
    } else if (row.action === 'ORDER_DELETED') {
      title = 'Pesanan dihapus';
      message = `Pesanan${code} telah dihapus oleh panitia.`;
    } else if (row.action.startsWith('EVENT_')) {
      title = 'Aktivitas event';
      message = `${details.title || 'Event'} ${row.action === 'EVENT_CREATED' ? 'ditambahkan' : row.action === 'EVENT_UPDATED' ? 'diperbarui' : 'diduplikasi'}.`;
    }
    return { id: row.id, type: row.action, title, message, created_at: row.created_at, actor_name: row.actor_name };
  });
  res.json({ notifications, unread_count: 0 });
});

app.get('/api/admin/profile', requireRole('admin'), (req, res) => {
  const user = db.prepare('SELECT id, username, display_name, photo_data FROM users WHERE id = ? AND role = \'admin\'').get(req.user.id);
  res.json({ user });
});

app.patch('/api/admin/profile', requireRole('admin'), (req, res) => {
  const displayName = typeof req.body.nama_lengkap === 'string' ? req.body.nama_lengkap.trim() : '';
  const username = typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const currentPassword = typeof req.body.password_sekarang === 'string' ? req.body.password_sekarang : '';
  const newPassword = typeof req.body.password_baru === 'string' ? req.body.password_baru : '';
  const photoData = typeof req.body.foto_data === 'string' ? req.body.foto_data : null;
  if (displayName.length < 2 || displayName.length > 120) return res.status(400).json({ error: 'Nama wajib diisi (2 sampai 120 karakter).' });
  if (!/^[a-z0-9._-]{3,120}$/i.test(username)) return res.status(400).json({ error: 'Username harus 3 sampai 120 karakter dan hanya boleh berisi huruf, angka, titik, garis bawah, atau strip.' });
  if (newPassword && (newPassword.length < 8 || newPassword.length > 128)) return res.status(400).json({ error: 'Kata sandi baru harus 8 sampai 128 karakter.' });
  if (photoData && (photoData.length > 1_400_000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photoData))) return res.status(400).json({ error: 'Foto profil harus JPG, PNG, atau WebP maksimal 1 MB.' });
  const duplicate = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(username, req.user.id);
  if (duplicate) return res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
  const user = db.prepare('SELECT password_salt, password_hash, photo_data FROM users WHERE id = ? AND role = \'admin\'').get(req.user.id);
  let passwordSalt = user.password_salt;
  let passwordHash = user.password_hash;
  if (newPassword) {
    if (!currentPassword) return res.status(400).json({ error: 'Masukkan kata sandi lama untuk mengganti kata sandi.' });
    const currentHash = crypto.scryptSync(currentPassword, Buffer.from(user.password_salt, 'hex'), 64);
    if (!crypto.timingSafeEqual(Buffer.from(user.password_hash, 'hex'), currentHash)) return res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
    const salt = crypto.randomBytes(16);
    passwordSalt = salt.toString('hex');
    passwordHash = crypto.scryptSync(newPassword, salt, 64).toString('hex');
  }
  const nextPhoto = photoData ?? user.photo_data;
  db.prepare('UPDATE users SET username = ?, display_name = ?, password_salt = ?, password_hash = ?, photo_data = ? WHERE id = ?')
    .run(username, displayName, passwordSalt, passwordHash, nextPhoto, req.user.id);
  writeAudit(req, 'user', req.user.id, 'ADMIN_PROFILE_UPDATED', { changed_password: Boolean(newPassword), changed_photo: Boolean(photoData), changed_username: true });
  res.json({ user: { ...req.user, username, display_name: displayName, photo_data: nextPhoto } });
});

app.get('/api/admin/accounts', requireRole('admin'), (_req, res) => {
  res.json(db.prepare(`
    SELECT id, username, display_name, no_wa, address, role, status, created_at
    FROM users WHERE deleted_at IS NULL ORDER BY CASE role WHEN 'admin' THEN 0 ELSE 1 END, created_at DESC
  `).all().map((user) => ({ ...user, is_primary: user.username === 'admin' })));
});

app.get('/api/admin/accounts/trash', requireRole('admin'), (_req, res) => {
  res.json(db.prepare(`
    SELECT id, display_name, role, deleted_at FROM users
    WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, id DESC
  `).all());
});

app.post('/api/admin/accounts', requireRole('admin'), (req, res) => {
  const role = req.body.role;
  const displayName = typeof req.body.nama_lengkap === 'string' ? req.body.nama_lengkap.trim() : '';
  if (!['admin', 'buyer'].includes(role)) return res.status(400).json({ error: 'Jenis akun tidak valid.' });
  if (displayName.length < 2 || displayName.length > 120) return res.status(400).json({ error: 'Nama wajib diisi (2 sampai 120 karakter).' });

  let username = '';
  let noWa = '';
  let address = '';
  let pinSalt = '';
  let pinHash = '';
  let passwordSalt = '';
  let passwordHash = '';
  let password = typeof req.body.password === 'string' ? req.body.password : '';
  if (role === 'admin') {
    username = typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    if (username.length < 3 || username.length > 120 || !/^[a-z0-9._@+-]+$/.test(username)) return res.status(400).json({ error: 'Username admin tidak valid.' });
    if (password.length < 8 || password.length > 128) return res.status(400).json({ error: 'Kata sandi admin minimal 8 karakter.' });
    const salt = crypto.randomBytes(16);
    passwordSalt = salt.toString('hex');
    passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
  } else {
    noWa = typeof req.body.no_wa === 'string' ? req.body.no_wa.trim() : '';
    address = typeof req.body.alamat === 'string' ? req.body.alamat.trim() : '';
    const pin = typeof req.body.pin === 'string' ? req.body.pin.trim() : '';
    const normalizedPhone = normalizeIndonesianPhone(noWa);
    if (!/^62\d{8,13}$/.test(normalizedPhone)) return res.status(400).json({ error: 'Nomor HP tidak valid.' });
    if (address.length < 2 || address.length > 240) return res.status(400).json({ error: 'Alamat wajib diisi (maksimal 240 karakter).' });
    if (!/^\d{4,6}$/.test(pin)) return res.status(400).json({ error: 'PIN harus terdiri dari 4 sampai 6 angka.' });
    const exists = db.prepare("SELECT no_wa FROM users WHERE role = 'buyer' AND no_wa != ''").all().some((user) => normalizeIndonesianPhone(user.no_wa) === normalizedPhone);
    if (exists) return res.status(409).json({ error: 'Nomor HP sudah terdaftar.' });
    noWa = `+${normalizedPhone}`;
    username = `buyer-${crypto.randomBytes(16).toString('hex')}`;
    password = crypto.randomBytes(32).toString('hex');
    const salt = crypto.randomBytes(16);
    passwordSalt = salt.toString('hex');
    passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
    pinSalt = crypto.randomBytes(16).toString('hex');
    pinHash = crypto.scryptSync(pin, Buffer.from(pinSalt, 'hex'), 64).toString('hex');
  }
  if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) return res.status(409).json({ error: 'Username sudah digunakan.' });
  const created = db.prepare(`
    INSERT INTO users (username, display_name, no_wa, address, role, password_salt, password_hash, pin_salt, pin_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(username, displayName, noWa, address, role, passwordSalt, passwordHash, pinSalt, pinHash);
  writeAudit(req, 'user', created.lastInsertRowid, 'ACCOUNT_CREATED', { role, username });
  res.status(201).json({ success: true, id: Number(created.lastInsertRowid), role });
});

app.patch('/api/admin/accounts/:id', requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare('SELECT id, role, username, no_wa, address FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'Akun tidak ditemukan.' });
  const displayName = typeof req.body.nama_lengkap === 'string' ? req.body.nama_lengkap.trim() : '';
  const noWa = typeof req.body.no_wa === 'string' ? req.body.no_wa.trim() : (user.no_wa || '');
  const address = typeof req.body.alamat === 'string' ? req.body.alamat.trim() : (user.address || '');
  if (displayName.length < 2 || displayName.length > 120) return res.status(400).json({ error: 'Nama wajib diisi (2 sampai 120 karakter).' });
  if (user.role === 'buyer' && (!/^\+?[0-9 ()-]{8,24}$/.test(noWa) || !/^62\d{8,13}$/.test(normalizeIndonesianPhone(noWa)))) return res.status(400).json({ error: 'Nomor HP tidak valid.' });
  if (user.role === 'buyer' && (address.length < 2 || address.length > 240)) return res.status(400).json({ error: 'Alamat wajib diisi (maksimal 240 karakter).' });
  const duplicate = user.role === 'buyer' ? db.prepare("SELECT id FROM users WHERE role = 'buyer' AND id != ? AND no_wa != ''").all(id).some((entry) => normalizeIndonesianPhone(db.prepare('SELECT no_wa FROM users WHERE id = ?').get(entry.id).no_wa) === normalizeIndonesianPhone(noWa)) : false;
  if (duplicate) return res.status(409).json({ error: 'Nomor HP sudah terdaftar.' });
  if (user.role === 'admin') {
    const newPassword = typeof req.body.password === 'string' ? req.body.password : '';
    if (newPassword) {
      if (newPassword.length < 8 || newPassword.length > 128) return res.status(400).json({ error: 'Kata sandi admin minimal 8 karakter.' });
      const salt = crypto.randomBytes(16);
      db.prepare('UPDATE users SET display_name = ?, password_salt = ?, password_hash = ? WHERE id = ?').run(displayName, salt.toString('hex'), crypto.scryptSync(newPassword, salt, 64).toString('hex'), id);
    } else {
      db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(displayName, id);
    }
  } else {
    db.prepare('UPDATE users SET display_name = ?, no_wa = ?, address = ? WHERE id = ?').run(displayName, noWa, address, id);
  }
  writeAudit(req, 'user', id, 'ACCOUNT_UPDATED', { role: user.role });
  res.json({ success: true });
});

app.delete('/api/admin/accounts/:id', requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const target = db.prepare('SELECT id, username, role, status, deleted_at FROM users WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'Akun tidak ditemukan.' });
  if (target.username === 'admin') return res.status(403).json({ error: 'Akun admin utama tidak dapat dihapus.' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'Akun yang sedang digunakan tidak dapat dihapus.' });
  if (target.deleted_at) return res.status(409).json({ error: 'Akun sudah berada di Kotak Sampah.' });
  const remove = db.transaction(() => {
    db.prepare("UPDATE users SET deleted_at = datetime('now', 'localtime'), deleted_status = ?, status = 'SUSPENDED' WHERE id = ?").run(target.status, id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    writeAudit(req, 'user', id, 'ACCOUNT_TRASHED', { role: target.role, username: target.username });
  });
  remove();
  res.json({ success: true, trashed: true });
});

function parseAccountIds(rawIds) {
  if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 500) return null;
  const ids = [...new Set(rawIds.map(Number))];
  return ids.some((id) => !Number.isSafeInteger(id) || id < 1) ? null : ids;
}

app.post('/api/admin/accounts/restore', requireRole('admin'), (req, res) => {
  const ids = parseAccountIds(req.body.ids);
  if (!ids) return res.status(400).json({ error: 'Pilih setidaknya satu akun dengan ID yang valid.' });
  const placeholders = ids.map(() => '?').join(',');
  const targets = db.prepare(`SELECT id, role FROM users WHERE deleted_at IS NOT NULL AND id IN (${placeholders})`).all(...ids);
  if (targets.length !== ids.length) return res.status(404).json({ error: 'Sebagian akun di Kotak Sampah tidak ditemukan.' });
  const restore = db.transaction(() => {
    db.prepare(`UPDATE users SET status = deleted_status, deleted_status = 'ACTIVE', deleted_at = NULL WHERE id IN (${placeholders})`).run(...ids);
    for (const target of targets) writeAudit(req, 'user', target.id, 'ACCOUNT_RESTORED', { role: target.role });
  });
  restore();
  res.json({ restored: targets.length });
});

app.post('/api/admin/accounts/permanent-delete', requireRole('admin'), (req, res) => {
  const ids = parseAccountIds(req.body.ids);
  if (!ids) return res.status(400).json({ error: 'Pilih setidaknya satu akun dengan ID yang valid.' });
  const placeholders = ids.map(() => '?').join(',');
  const targets = db.prepare(`SELECT id, username, role FROM users WHERE deleted_at IS NOT NULL AND id IN (${placeholders})`).all(...ids);
  if (targets.length !== ids.length) return res.status(404).json({ error: 'Sebagian akun di Kotak Sampah tidak ditemukan.' });
  if (targets.some((target) => target.id === req.user.id || target.username === 'admin')) return res.status(403).json({ error: 'Akun utama atau akun yang sedang digunakan tidak dapat dihapus.' });
  const remove = db.transaction(() => {
    for (const target of targets) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
      db.prepare('UPDATE pesanan SET user_id = NULL WHERE user_id = ?').run(target.id);
      db.prepare('UPDATE class_tickets SET checked_in_by = NULL WHERE checked_in_by = ?').run(target.id);
      writeAudit(req, 'user', target.id, 'ACCOUNT_PERMANENTLY_DELETED', { role: target.role, username: target.username });
      db.prepare('DELETE FROM users WHERE id = ?').run(target.id);
    }
  });
  remove();
  res.json({ deleted: targets.length });
});

app.patch('/api/admin/users/:id/status', requireRole('admin'), (req, res) => {
  const userId = Number(req.params.id);
  const status = req.body.status;
  if (!['ACTIVE', 'SUSPENDED'].includes(status)) return res.status(400).json({ error: 'Status akun tidak valid.' });
  const target = db.prepare('SELECT id, username, role, status FROM users WHERE id = ?').get(userId);
  if (!target) return res.status(404).json({ error: 'Akun tidak ditemukan.' });
  if (target.username === 'admin') return res.status(403).json({ error: 'Akun admin utama tidak dapat dinonaktifkan.' });
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, userId);
  if (status === 'SUSPENDED') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  writeAudit(req, 'user', userId, 'ACCOUNT_STATUS_CHANGED', { role: target.role, from: target.status, to: status });
  res.json({ success: true, status });
});

app.get('/api/admin/logs', requireRole('admin'), (req, res) => {
  const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 100));
  const logs = db.prepare(`
    SELECT l.*, u.username AS actor_username, u.display_name AS actor_name
    FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_user_id
    ORDER BY l.id DESC LIMIT ?
  `).all(limit);
  res.json(logs.map((entry) => ({ ...entry, details: JSON.parse(entry.details) })));
});

function releaseExpiredOrders() {
  const proofTimeoutMinutes = getProofUploadTimeoutMinutes();
  const release = db.transaction((now) => {
    const expiredOrderIds = [];
    const expiredOrders = db.prepare(`
      SELECT id, event_id, kode_urut, detail_items, status_bayar, bukti_transfer, catatan_transfer FROM pesanan
      WHERE (status_bayar = 'BELUM LUNAS' AND COALESCE(bukti_transfer, '') = '' AND datetime(created_at, '+' || ? || ' minutes') <= datetime('now'))
        OR (status_bayar = 'PENDING' AND expires_at <= ?)
    `).all(proofTimeoutMinutes, now);
    const restoreQuota = db.prepare(`
      UPDATE kelas_lomba SET kuota_tersisa = MIN(kuota_total, kuota_tersisa + ?)
      WHERE id = ? AND event_id = ?
    `);
    const cancelOrder = db.prepare(`
      UPDATE pesanan SET status_bayar = 'BATAL', nomor_gantangan = '', nomor_tiket = '[]',
        payment_state = 'DITOLAK', payment_rejection_reason = ?, catatan_pembatalan = ?,
        refund_status = CASE WHEN COALESCE(bukti_transfer, '') <> '' OR COALESCE(catatan_transfer, '') <> '' THEN 'PERLU_PENGEMBALIAN' ELSE refund_status END,
        refund_updated_at = CASE WHEN COALESCE(bukti_transfer, '') <> '' OR COALESCE(catatan_transfer, '') <> '' THEN datetime('now', 'localtime') ELSE refund_updated_at END
      WHERE id = ? AND status_bayar IN ('BELUM LUNAS', 'PENDING')
    `);
    for (const order of expiredOrders) {
      for (const item of JSON.parse(order.detail_items)) restoreQuota.run(item.quantity, item.id, order.event_id);
      const reason = order.status_bayar === 'BELUM LUNAS'
        ? `Bukti transfer belum diunggah dalam ${proofTimeoutMinutes} menit.`
        : 'Melewati batas waktu pembayaran event.';
      if (cancelOrder.run(reason, reason, order.id).changes) {
        db.prepare('DELETE FROM class_tickets WHERE order_id = ?').run(order.id);
        writeAudit(null, 'order', order.id, 'ORDER_EXPIRED', { returned_quota: true, reason, refund_required: Boolean(order.bukti_transfer || order.catatan_transfer) });
        expiredOrderIds.push(order.id);
      }
    }
    return expiredOrderIds;
  });
  const expiredOrderIds = release.immediate(Date.now());
  expiredOrderIds.forEach((orderId) => notifyOrderWhatsApp(orderId, 'cancelled'));
  return expiredOrderIds.length;
}

function safelyReleaseExpiredOrders() {
  try {
    return releaseExpiredOrders();
  } catch (error) {
    console.error('Gagal menjalankan cleanup pesanan kedaluwarsa:', error);
    return 0;
  }
}

safelyReleaseExpiredOrders();
const expiryTimer = setInterval(safelyReleaseExpiredOrders, 60_000);
expiryTimer.unref();

function resolveEventId(value) {
  if (value !== undefined) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 && db.prepare('SELECT id FROM events WHERE id = ?').get(id) ? id : null;
  }
  const active = db.prepare('SELECT id FROM events WHERE is_active = 1 AND is_archived = 0 ORDER BY id DESC LIMIT 1').get();
  return active ? active.id : null;
}

app.get('/api/events', (req, res) => {
  archiveExpiredEvents();
  const events = db.prepare(`
    SELECT e.*, COUNT(DISTINCT k.id) AS total_kelas, COUNT(DISTINCT p.id) AS total_transaksi
    FROM events e
    LEFT JOIN kelas_lomba k ON k.event_id = e.id
    LEFT JOIN pesanan p ON p.event_id = e.id
    GROUP BY e.id ORDER BY e.id DESC
  `).all();
  res.json(events);
});

app.post('/api/events', requireRole('admin'), (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const eventDate = typeof req.body.event_date === 'string' ? req.body.event_date.trim() : '';
  const location = typeof req.body.location === 'string' ? req.body.location.trim() : '';
  const startTime = typeof req.body.start_time === 'string' ? req.body.start_time.trim().slice(0, 40) : '';
  const bannerData = typeof req.body.banner_data === 'string' ? req.body.banner_data : '';
  const posterBrosurData = typeof req.body.poster_brosur_data === 'string' ? req.body.poster_brosur_data : '';
  const posterJadwalData = typeof req.body.poster_jadwal_data === 'string' ? req.body.poster_jadwal_data : '';
  let supportingImages = [];
  if (Array.isArray(req.body.supporting_images_data)) supportingImages = req.body.supporting_images_data;
  else if (typeof req.body.supporting_images_data === 'string') {
    try { const parsed = JSON.parse(req.body.supporting_images_data); if (Array.isArray(parsed)) supportingImages = parsed; } catch (error) {}
  }
  if (!supportingImages.length) supportingImages = [posterBrosurData, posterJadwalData].filter(Boolean);
  supportingImages = supportingImages.filter((image) => typeof image === 'string' && /^data:image\/(jpeg|png|webp);base64,/i.test(image)).slice(0, 20);
  const eventNote = typeof req.body.catatan_event === 'string' ? req.body.catatan_event.trim().slice(0, 2000) : '';
  if (bannerData && (!/^data:image\/webp;base64,/i.test(bannerData) || bannerData.length > 3_000_000)) return res.status(400).json({ error: 'Banner event tidak valid atau terlalu besar.' });
  const classes = req.body.classes;
  const maxTickets = Number(req.body.max_tickets_per_order ?? 99);
  const holdMinutes = Number(req.body.hold_minutes ?? 1440);
  if (!title || title.length > 140) return res.status(400).json({ error: 'Judul event wajib diisi (maksimal 140 karakter).' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || Number.isNaN(Date.parse(`${eventDate}T00:00:00`))) return res.status(400).json({ error: 'Tanggal event tidak valid.' });
  if (!location || location.length > 220) return res.status(400).json({ error: 'Lokasi event wajib diisi (maksimal 220 karakter).' });
  if (!Number.isSafeInteger(maxTickets) || maxTickets < 1 || maxTickets > 999) return res.status(400).json({ error: 'Batas tiket per transaksi harus 1 sampai 999.' });
  if (!Number.isSafeInteger(holdMinutes) || holdMinutes < 5 || holdMinutes > 10080) return res.status(400).json({ error: 'Durasi hold harus 5 sampai 10.080 menit.' });
  if (!Array.isArray(classes) || classes.length < 1 || classes.length > 100) return res.status(400).json({ error: 'Tambahkan antara 1 sampai 100 kelas lomba.' });
  const isPastEvent = eventDate < currentLocalDate();
  const initialStatus = typeof req.body.status === 'string' ? req.body.status.trim().toUpperCase() : 'ACTIVE';
  if (!['ACTIVE', 'INACTIVE'].includes(initialStatus)) return res.status(400).json({ error: 'Status event tidak valid.' });
  const initialActive = initialStatus === 'ACTIVE' && !isPastEvent ? 1 : 0;

  const normalizedClasses = [];
  for (const [index, item] of classes.entries()) {
    const bird = typeof item.jenis_burung === 'string' ? item.jenis_burung.trim() : '';
    const className = typeof item.kelas === 'string' ? item.kelas.trim() : '';
    const gantangan = typeof item.gantangan === 'string' ? item.gantangan.trim() : '';
    const price = Number(item.harga);
    const quota = Number(item.kuota);
    if (!bird || bird.length > 80 || !className || className.length > 80 || !gantangan || gantangan.length > 30) {
      return res.status(400).json({ error: `Lengkapi jenis burung, nama kelas, dan gantangan di baris ${index + 1}.` });
    }
    if (!Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(quota) || quota < 0 || quota > 1000000) {
      return res.status(400).json({ error: `Harga atau kuota tidak valid di baris ${index + 1}.` });
    }
    normalizedClasses.push({
      bird,
      className,
      gantangan,
      price,
      quota,
      highlight: item.is_highlight ? 1 : 0,
      sesi: typeof item.sesi === 'string' ? item.sesi.trim().slice(0, 40) : '',
      waktu: typeof item.waktu === 'string' ? item.waktu.trim().slice(0, 60) : '',
      keterangan: typeof item.keterangan === 'string' ? item.keterangan.trim().slice(0, 500) : ''
    });
  }

  try {
    const createEvent = db.transaction(() => {
      const eventResult = db.prepare(`
        INSERT INTO events (title, event_date, location, start_time, is_active, is_archived, max_tickets_per_order, hold_minutes, banner_data, poster_brosur_data, poster_jadwal_data, catatan_event, supporting_images_data)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(title, eventDate, location, startTime, initialActive, isPastEvent ? 1 : 0, maxTickets, holdMinutes, bannerData, posterBrosurData, posterJadwalData, eventNote, JSON.stringify(supportingImages));
      const insertClass = db.prepare(`
        INSERT INTO kelas_lomba (event_id, no_urut, jenis_burung, kelas, harga, gantangan, kuota_total, kuota_tersisa, is_highlight, sesi, waktu, keterangan)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      normalizedClasses.forEach((item, index) => insertClass.run(eventResult.lastInsertRowid, index + 1, item.bird, item.className, item.price, item.gantangan, item.quota, item.quota, item.highlight, item.sesi, item.waktu, item.keterangan));
      const insertMasterData = db.prepare('INSERT OR IGNORE INTO master_data (category, name) VALUES (?, ?)');
      const masterValues = {
        bird: [...new Set(normalizedClasses.map((item) => item.bird))],
        class: [...new Set(normalizedClasses.map((item) => item.className))],
        gantangan: [...new Set(normalizedClasses.map((item) => item.gantangan))]
      };
      for (const [category, names] of Object.entries(masterValues)) for (const name of names) insertMasterData.run(category, name);
      const created = db.prepare('SELECT * FROM events WHERE id = ?').get(eventResult.lastInsertRowid);
      writeAudit(req, 'event', created.id, 'EVENT_CREATED', { title, class_count: normalizedClasses.length, max_tickets_per_order: maxTickets, hold_minutes: holdMinutes });
      return created;
    });
    res.status(201).json(createEvent());
  } catch {
    res.status(500).json({ error: 'Event gagal disimpan.' });
  }
});

app.post('/api/events/:id/duplicate', requireRole('admin'), (req, res) => {
  archiveExpiredEvents();
  const sourceId = Number(req.params.id);
  const source = db.prepare('SELECT * FROM events WHERE id = ?').get(sourceId);
  if (!source) return res.status(404).json({ error: 'Event tidak ditemukan.' });
  const title = typeof req.body.title === 'string' && req.body.title.trim() ? req.body.title.trim() : `${source.title} - Salinan`;
  const eventDate = typeof req.body.event_date === 'string' && req.body.event_date ? req.body.event_date : source.event_date;
  const location = typeof req.body.location === 'string' && req.body.location.trim() ? req.body.location.trim() : source.location;
  const startTime = typeof req.body.start_time === 'string' ? req.body.start_time.trim().slice(0, 40) : (source.start_time || '');
  const bannerData = typeof req.body.banner_data === 'string' ? req.body.banner_data : (source.banner_data || '');
  const posterBrosurData = typeof req.body.poster_brosur_data === 'string' ? req.body.poster_brosur_data : (source.poster_brosur_data || '');
  const posterJadwalData = typeof req.body.poster_jadwal_data === 'string' ? req.body.poster_jadwal_data : (source.poster_jadwal_data || '');
  let supportingImages = [];
  if (Array.isArray(req.body.supporting_images_data)) supportingImages = req.body.supporting_images_data;
  else if (typeof req.body.supporting_images_data === 'string') { try { supportingImages = JSON.parse(req.body.supporting_images_data); } catch (error) {} }
  if (!Array.isArray(supportingImages) || !supportingImages.length) {
    try { const parsed = JSON.parse(source.supporting_images_data || '[]'); supportingImages = Array.isArray(parsed) ? parsed : []; } catch (error) {}
  }
  if (!supportingImages.length) supportingImages = [posterBrosurData, posterJadwalData].filter(Boolean);
  supportingImages = supportingImages.filter((image) => typeof image === 'string' && /^data:image\/(jpeg|png|webp);base64,/i.test(image)).slice(0, 20);
  const eventNote = typeof req.body.catatan_event === 'string' ? req.body.catatan_event.trim().slice(0, 2000) : (source.catatan_event || '');
  const maxTickets = Number(req.body.max_tickets_per_order ?? source.max_tickets_per_order);
  const holdMinutes = Number(req.body.hold_minutes ?? source.hold_minutes);
  if (title.length > 140 || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || !location || location.length > 220 || !Number.isSafeInteger(maxTickets) || maxTickets < 1 || maxTickets > 999 || !Number.isSafeInteger(holdMinutes) || holdMinutes < 5 || holdMinutes > 10080) {
    return res.status(400).json({ error: 'Judul, tanggal, atau lokasi event tidak valid.' });
  }
  const isPastEvent = eventDate < currentLocalDate();
  const duplicateStatus = typeof req.body.status === 'string' ? req.body.status.trim().toUpperCase() : (source.is_active ? 'ACTIVE' : 'INACTIVE');
  if (!['ACTIVE', 'INACTIVE'].includes(duplicateStatus)) return res.status(400).json({ error: 'Status event duplikat tidak valid.' });
  const duplicate = db.transaction(() => {
    const classes = db.prepare('SELECT * FROM kelas_lomba WHERE event_id = ? ORDER BY no_urut').all(sourceId);
    const result = db.prepare(`
      INSERT INTO events (title, event_date, location, start_time, is_active, is_archived, max_tickets_per_order, hold_minutes, banner_data, poster_brosur_data, poster_jadwal_data, catatan_event, supporting_images_data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(title, eventDate, location, startTime, duplicateStatus === 'ACTIVE' && !isPastEvent ? 1 : 0, isPastEvent ? 1 : 0, maxTickets, holdMinutes, bannerData, posterBrosurData, posterJadwalData, eventNote, JSON.stringify(supportingImages));
    const insertClass = db.prepare(`
      INSERT INTO kelas_lomba (event_id, no_urut, jenis_burung, kelas, harga, gantangan, kuota_total, kuota_tersisa, is_highlight, sesi, waktu, keterangan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of classes) {
      insertClass.run(result.lastInsertRowid, item.no_urut, item.jenis_burung, item.kelas, item.harga, item.gantangan, item.kuota_total, item.kuota_total, item.is_highlight, item.sesi || '', item.waktu || '', item.keterangan || '');
    }
    const created = db.prepare('SELECT * FROM events WHERE id = ?').get(result.lastInsertRowid);
    writeAudit(req, 'event', created.id, 'EVENT_DUPLICATED', { source_event_id: sourceId, title });
    return created;
  });
  res.status(201).json(duplicate());
});

app.patch('/api/events/:id', requireRole('admin'), (req, res) => {
  const eventId = Number(req.params.id);
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const eventDate = typeof req.body.event_date === 'string' ? req.body.event_date.trim() : '';
  const location = typeof req.body.location === 'string' ? req.body.location.trim() : '';
  const bannerData = typeof req.body.banner_data === 'string' ? req.body.banner_data : null;
  const posterBrosurData = typeof req.body.poster_brosur_data === 'string' ? req.body.poster_brosur_data : null;
  const posterJadwalData = typeof req.body.poster_jadwal_data === 'string' ? req.body.poster_jadwal_data : null;
  let supportingImages = null;
  if (Array.isArray(req.body.supporting_images_data)) supportingImages = req.body.supporting_images_data;
  else if (typeof req.body.supporting_images_data === 'string') { try { const parsed = JSON.parse(req.body.supporting_images_data); if (Array.isArray(parsed)) supportingImages = parsed; } catch (error) {} }
  if (supportingImages) supportingImages = supportingImages.filter((image) => typeof image === 'string' && /^data:image\/(jpeg|png|webp);base64,/i.test(image)).slice(0, 20);
  const eventNote = typeof req.body.catatan_event === 'string' ? req.body.catatan_event.trim().slice(0, 2000) : null;
  if (bannerData && (!/^data:image\/webp;base64,/i.test(bannerData) || bannerData.length > 3_000_000)) return res.status(400).json({ error: 'Banner event tidak valid atau terlalu besar.' });
  const currentEvent = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
  if (!currentEvent) return res.status(404).json({ error: 'Event tidak ditemukan.' });
  const startTime = typeof req.body.start_time === 'string' ? req.body.start_time.trim().slice(0, 40) : (currentEvent.start_time || '');
  const eventStatus = req.body.status === undefined ? null : typeof req.body.status === 'string' ? req.body.status.trim().toUpperCase() : '';
  if (eventStatus !== null && !['ACTIVE', 'INACTIVE'].includes(eventStatus)) return res.status(400).json({ error: 'Status event tidak valid.' });
  const maxTickets = Number(req.body.max_tickets_per_order ?? currentEvent.max_tickets_per_order);
  const holdMinutes = Number(req.body.hold_minutes ?? currentEvent.hold_minutes);
  if (!title || title.length > 140 || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || !location || location.length > 220 || !Number.isSafeInteger(maxTickets) || maxTickets < 1 || maxTickets > 999 || !Number.isSafeInteger(holdMinutes) || holdMinutes < 5 || holdMinutes > 10080) {
    return res.status(400).json({ error: 'Judul, tanggal, atau lokasi event tidak valid.' });
  }
  if (eventStatus === 'ACTIVE' && (currentEvent.is_archived || eventDate < currentLocalDate())) return res.status(409).json({ error: 'Event yang sudah selesai dan diarsipkan tidak dapat diaktifkan.' });
  const classRows = req.body.classes;
  const currentClasses = classRows === undefined ? [] : db.prepare('SELECT * FROM kelas_lomba WHERE event_id = ? ORDER BY no_urut').all(eventId);
  const currentClassesById = new Map(currentClasses.map((item) => [item.id, item]));
  const retainedIds = new Set();
  const normalizedClasses = [];
  if (classRows !== undefined) {
    if (!Array.isArray(classRows) || classRows.length < 1 || classRows.length > 100) return res.status(400).json({ error: 'Event harus memiliki antara 1 sampai 100 kelas.' });
    for (const [index, item] of classRows.entries()) {
      const bird = typeof item.jenis_burung === 'string' ? item.jenis_burung.trim() : '';
      const className = typeof item.kelas === 'string' ? item.kelas.trim() : '';
      const gantangan = typeof item.gantangan === 'string' ? item.gantangan.trim() : '';
      const price = Number(item.harga);
      const quota = Number(item.kuota);
      const id = item.id === undefined || item.id === null ? null : Number(item.id);
      if (!bird || bird.length > 80 || !className || className.length > 80 || !gantangan || gantangan.length > 30) {
        return res.status(400).json({ error: `Lengkapi jenis burung, nama kelas, dan gantangan di baris ${index + 1}.` });
      }
      if (!Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(quota) || quota < 0 || quota > 1000000) {
        return res.status(400).json({ error: `Harga atau kuota tidak valid di baris ${index + 1}.` });
      }
      const existing = id === null ? null : currentClassesById.get(id);
      if (id !== null && (!Number.isSafeInteger(id) || !existing || retainedIds.has(id))) return res.status(400).json({ error: `Kelas pada baris ${index + 1} tidak valid.` });
      const sold = existing ? existing.kuota_total - existing.kuota_tersisa : 0;
      if (quota < sold) return res.status(409).json({ error: `Kuota kelas ${className} tidak dapat di bawah tiket terjual (${sold}).` });
      if (existing) retainedIds.add(id);
      normalizedClasses.push({
        id,
        bird,
        className,
        gantangan,
        price,
        quota,
        sold,
        highlight: item.is_highlight ? 1 : 0,
        sesi: typeof item.sesi === 'string' ? item.sesi.trim().slice(0, 40) : '',
        waktu: typeof item.waktu === 'string' ? item.waktu.trim().slice(0, 60) : '',
        keterangan: typeof item.keterangan === 'string' ? item.keterangan.trim().slice(0, 500) : ''
      });
    }
    const removedClasses = currentClasses.filter((item) => !retainedIds.has(item.id));
    for (const item of removedClasses) {
      const sold = item.kuota_total - item.kuota_tersisa;
      const ticketCount = db.prepare('SELECT COUNT(*) AS count FROM class_tickets WHERE class_id = ?').get(item.id).count;
      if (sold > 0 || ticketCount > 0) return res.status(409).json({ error: `Kelas ${item.kelas} memiliki tiket terkait dan tidak dapat dihapus.` });
    }
  }
  const before = { title: currentEvent.title, event_date: currentEvent.event_date, location: currentEvent.location, is_active: currentEvent.is_active, max_tickets_per_order: currentEvent.max_tickets_per_order, hold_minutes: currentEvent.hold_minutes };
  const updateEvent = db.transaction(() => {
    db.prepare(`UPDATE events SET title = ?, event_date = ?, location = ?, start_time = ?, max_tickets_per_order = ?, hold_minutes = ?,
      banner_data = CASE WHEN ? IS NOT NULL THEN ? ELSE banner_data END,
      poster_brosur_data = CASE WHEN ? IS NOT NULL THEN ? ELSE poster_brosur_data END,
      poster_jadwal_data = CASE WHEN ? IS NOT NULL THEN ? ELSE poster_jadwal_data END,
      catatan_event = CASE WHEN ? IS NOT NULL THEN ? ELSE catatan_event END,
      supporting_images_data = CASE WHEN ? IS NOT NULL THEN ? ELSE supporting_images_data END
      WHERE id = ?`).run(title, eventDate, location, startTime, maxTickets, holdMinutes,
      bannerData, bannerData, posterBrosurData, posterBrosurData, posterJadwalData, posterJadwalData,
      eventNote, eventNote,
      supportingImages === null ? null : JSON.stringify(supportingImages), supportingImages === null ? null : JSON.stringify(supportingImages), eventId);
    if (eventStatus !== null) db.prepare('UPDATE events SET is_active = ? WHERE id = ?').run(eventStatus === 'ACTIVE' ? 1 : 0, eventId);
    if (classRows !== undefined) {
      for (const item of currentClasses.filter((entry) => !retainedIds.has(entry.id))) {
        db.prepare('DELETE FROM kelas_lomba WHERE id = ?').run(item.id);
      }
      for (const item of normalizedClasses) {
        if (item.id !== null) {
          db.prepare(`UPDATE kelas_lomba SET jenis_burung = ?, kelas = ?, harga = ?, gantangan = ?, kuota_total = ?, kuota_tersisa = ?, is_highlight = ?, sesi = ?, waktu = ?, keterangan = ? WHERE id = ?`)
            .run(item.bird, item.className, item.price, item.gantangan, item.quota, item.quota - item.sold, item.highlight, item.sesi, item.waktu, item.keterangan, item.id);
        } else {
          const noUrut = db.prepare('SELECT COALESCE(MAX(no_urut), 0) + 1 AS next FROM kelas_lomba WHERE event_id = ?').get(eventId).next;
          db.prepare(`INSERT INTO kelas_lomba (event_id, no_urut, jenis_burung, kelas, harga, gantangan, kuota_total, kuota_tersisa, is_highlight, sesi, waktu, keterangan) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(eventId, noUrut, item.bird, item.className, item.price, item.gantangan, item.quota, item.quota, item.highlight, item.sesi, item.waktu, item.keterangan);
        }
      }
      const insertMasterData = db.prepare('INSERT OR IGNORE INTO master_data (category, name) VALUES (?, ?)');
      const masterValues = {
        bird: [...new Set(normalizedClasses.map((item) => item.bird))],
        class: [...new Set(normalizedClasses.map((item) => item.className))],
        gantangan: [...new Set(normalizedClasses.map((item) => item.gantangan))]
      };
      for (const [category, names] of Object.entries(masterValues)) for (const name of names) insertMasterData.run(category, name);
    }
    const after = { title, event_date: eventDate, location, start_time: startTime, is_active: eventStatus === null ? currentEvent.is_active : eventStatus === 'ACTIVE' ? 1 : 0, max_tickets_per_order: maxTickets, hold_minutes: holdMinutes };
    writeAudit(req, 'event', eventId, 'EVENT_UPDATED', { before, after, class_count: classRows === undefined ? undefined : normalizedClasses.length });
  });
  updateEvent();
  res.json(db.prepare('SELECT * FROM events WHERE id = ?').get(eventId));
});

app.patch('/api/events/:id/active', requireRole('admin'), (req, res) => {
  archiveExpiredEvents();
  const eventId = Number(req.params.id);
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
  if (!Number.isSafeInteger(eventId) || !event) return res.status(404).json({ error: 'Event tidak ditemukan.' });
  if (event.is_archived || event.event_date < currentLocalDate()) return res.status(409).json({ error: 'Event yang sudah selesai dan diarsipkan tidak dapat diaktifkan.' });
  const activate = db.transaction(() => {
    db.prepare('UPDATE events SET is_active = 1 WHERE id = ?').run(eventId);
    writeAudit(req, 'event', eventId, 'EVENT_ACTIVATED', { title: event.title });
  });
  activate();
  res.json(db.prepare('SELECT * FROM events WHERE id = ?').get(eventId));
});

app.patch('/api/events/:id/archive', requireRole('admin'), (req, res) => {
  archiveExpiredEvents();
  const eventId = Number(req.params.id);
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
  if (!Number.isSafeInteger(eventId) || !event) return res.status(404).json({ error: 'Event tidak ditemukan.' });
  const archive = req.body.is_archived === true || req.body.is_archived === 1;
  if (!archive && event.event_date < currentLocalDate()) return res.status(409).json({ error: 'Event yang tanggalnya terlewat tetap menjadi arsip.' });
  if (Boolean(event.is_archived) === archive) return res.json(event);
  const updateArchive = db.transaction(() => {
    db.prepare('UPDATE events SET is_archived = ?, is_active = CASE WHEN ? = 1 THEN 0 ELSE is_active END WHERE id = ?').run(archive ? 1 : 0, archive ? 1 : 0, eventId);
    writeAudit(req, 'event', eventId, archive ? 'EVENT_ARCHIVED' : 'EVENT_RESTORED', { title: event.title });
  });
  updateArchive();
  res.json(db.prepare('SELECT * FROM events WHERE id = ?').get(eventId));
});

function deleteAdminEvents(req, res, rawIds) {
  if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 100) return res.status(400).json({ error: 'Pilih setidaknya satu event.' });
  const eventIds = [...new Set(rawIds.map(Number))];
  if (eventIds.some((id) => !Number.isSafeInteger(id) || id < 1)) return res.status(400).json({ error: 'Daftar event tidak valid.' });
  const placeholders = eventIds.map(() => '?').join(',');
  const events = db.prepare(`SELECT * FROM events WHERE id IN (${placeholders})`).all(...eventIds);
  if (events.length !== eventIds.length) return res.status(404).json({ error: 'Sebagian event tidak ditemukan.' });
  const linkedOrders = db.prepare(`SELECT COUNT(*) AS count FROM pesanan WHERE event_id IN (${placeholders})`).get(...eventIds).count;
  if (linkedOrders > 0) return res.status(409).json({ error: 'Event yang memiliki transaksi tidak dapat dihapus. Arsipkan event sebagai gantinya.' });
  const remove = db.transaction(() => {
    for (const event of events) writeAudit(req, 'event', event.id, 'EVENT_DELETED', { title: event.title });
    db.prepare(`DELETE FROM events WHERE id IN (${placeholders})`).run(...eventIds);
  });
  try {
    remove();
    res.json({ deleted: eventIds.length });
  } catch {
    res.status(409).json({ error: 'Event tidak dapat dihapus karena masih memiliki data terkait.' });
  }
}

app.delete('/api/events/:id', requireRole('admin'), (req, res) => deleteAdminEvents(req, res, [req.params.id]));
app.post('/api/events/bulk-delete', requireRole('admin'), (req, res) => deleteAdminEvents(req, res, req.body.ids));

app.get('/api/kelas', (req, res) => {
  releaseExpiredOrders();
  const eventId = resolveEventId(req.query.event_id);
  if (!eventId) return res.status(404).json({ error: 'Event tidak ditemukan.' });
  res.json(db.prepare('SELECT * FROM kelas_lomba WHERE event_id = ? ORDER BY no_urut').all(eventId));
});

app.post('/api/events/:id/kelas', requireRole('admin'), (req, res) => {
  const eventId = Number(req.params.id);
  const bird = typeof req.body.jenis_burung === 'string' ? req.body.jenis_burung.trim() : '';
  const className = typeof req.body.kelas === 'string' ? req.body.kelas.trim() : '';
  const gantangan = typeof req.body.gantangan === 'string' ? req.body.gantangan.trim() : '';
  const price = Number(req.body.harga);
  const quota = Number(req.body.kuota);
  const sesi = typeof req.body.sesi === 'string' ? req.body.sesi.trim().slice(0, 40) : '';
  const waktu = typeof req.body.waktu === 'string' ? req.body.waktu.trim().slice(0, 60) : '';
  const keterangan = typeof req.body.keterangan === 'string' ? req.body.keterangan.trim().slice(0, 500) : '';
  if (!db.prepare('SELECT id FROM events WHERE id = ?').get(eventId)) return res.status(404).json({ error: 'Event tidak ditemukan.' });
  if (!bird || !className || !gantangan || !Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(quota) || quota < 0) {
    return res.status(400).json({ error: 'Data kelas dan kuota tidak valid.' });
  }
  const noUrut = db.prepare('SELECT COALESCE(MAX(no_urut), 0) + 1 AS next FROM kelas_lomba WHERE event_id = ?').get(eventId).next;
  const result = db.prepare(`
    INSERT INTO kelas_lomba (event_id, no_urut, jenis_burung, kelas, harga, gantangan, kuota_total, kuota_tersisa, is_highlight, sesi, waktu, keterangan)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(eventId, noUrut, bird, className, price, gantangan, quota, quota, req.body.is_highlight ? 1 : 0, sesi, waktu, keterangan);
  const created = db.prepare('SELECT * FROM kelas_lomba WHERE id = ?').get(result.lastInsertRowid);
  writeAudit(req, 'class', created.id, 'CLASS_CREATED', { event_id: eventId, no_urut: noUrut, quota_total: quota });
  res.status(201).json(created);
});

app.patch('/api/kelas/:id/kuota', requireRole('admin'), (req, res) => {
  const classId = Number(req.params.id);
  const quota = Number(req.body.kuota_total);
  if (!Number.isSafeInteger(quota) || quota < 0 || quota > 1000000) return res.status(400).json({ error: 'Kuota harus berupa bilangan antara 0 sampai 1.000.000.' });
  const updateQuota = db.transaction(() => {
    const eventClass = db.prepare('SELECT * FROM kelas_lomba WHERE id = ?').get(classId);
    if (!eventClass) return { error: 'Kelas tidak ditemukan.', status: 404 };
    const sold = eventClass.kuota_total - eventClass.kuota_tersisa;
    if (quota < sold) return { error: `Kuota tidak dapat di bawah tiket terjual (${sold}).`, status: 409 };
    db.prepare('UPDATE kelas_lomba SET kuota_total = ?, kuota_tersisa = ? WHERE id = ?').run(quota, quota - sold, classId);
    writeAudit(req, 'class', classId, 'CLASS_QUOTA_CHANGED', { from: eventClass.kuota_total, to: quota, sold });
    return { eventClass: db.prepare('SELECT * FROM kelas_lomba WHERE id = ?').get(classId) };
  });
  const result = updateQuota();
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result.eventClass);
});

app.patch('/api/kelas/:id', requireRole('admin'), (req, res) => {
  const classId = Number(req.params.id);
  const bird = typeof req.body.jenis_burung === 'string' ? req.body.jenis_burung.trim() : '';
  const className = typeof req.body.kelas === 'string' ? req.body.kelas.trim() : '';
  const gantangan = typeof req.body.gantangan === 'string' ? req.body.gantangan.trim() : '';
  const price = Number(req.body.harga);
  const quota = Number(req.body.kuota_total);
  const sesi = typeof req.body.sesi === 'string' ? req.body.sesi.trim().slice(0, 40) : '';
  const waktu = typeof req.body.waktu === 'string' ? req.body.waktu.trim().slice(0, 60) : '';
  const keterangan = typeof req.body.keterangan === 'string' ? req.body.keterangan.trim().slice(0, 500) : '';
  if (!bird || !className || !gantangan || !Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(quota) || quota < 0) {
    return res.status(400).json({ error: 'Data kelas dan kuota tidak valid.' });
  }
  const eventClass = db.prepare('SELECT * FROM kelas_lomba WHERE id = ?').get(classId);
  if (!eventClass) return res.status(404).json({ error: 'Kelas tidak ditemukan.' });
  const sold = eventClass.kuota_total - eventClass.kuota_tersisa;
  if (quota < sold) return res.status(409).json({ error: `Kuota tidak dapat di bawah tiket terjual (${sold}).` });
  db.prepare(`
    UPDATE kelas_lomba SET jenis_burung = ?, kelas = ?, harga = ?, gantangan = ?, kuota_total = ?, kuota_tersisa = ?, is_highlight = ?, sesi = ?, waktu = ?, keterangan = ?
    WHERE id = ?
  `).run(bird, className, price, gantangan, quota, quota - sold, req.body.is_highlight ? 1 : 0, sesi, waktu, keterangan, classId);
  const updated = db.prepare('SELECT * FROM kelas_lomba WHERE id = ?').get(classId);
  writeAudit(req, 'class', classId, 'CLASS_UPDATED', { before: eventClass, after: updated });
  res.json(updated);
});

app.delete('/api/kelas/:id', requireRole('admin'), (req, res) => {
  const eventClass = db.prepare('SELECT kuota_total, kuota_tersisa FROM kelas_lomba WHERE id = ?').get(Number(req.params.id));
  if (!eventClass) return res.status(404).json({ error: 'Kelas tidak ditemukan.' });
  if (eventClass.kuota_total !== eventClass.kuota_tersisa) return res.status(409).json({ error: 'Kelas yang sudah memiliki tiket terjual tidak dapat dihapus.' });
  db.prepare('DELETE FROM kelas_lomba WHERE id = ?').run(Number(req.params.id));
  writeAudit(req, 'class', Number(req.params.id), 'CLASS_DELETED');
  res.json({ success: true });
});

app.get('/api/nomor-berikutnya', (_req, res) => {
  const row = db.prepare(`
    SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'pesanan'), 0) + 1 AS next
  `).get();
  res.json({ kode_urut: `RMC-${String(row.next).padStart(3, '0')}` });
});

app.post('/api/admin/check-in', requireRole('admin'), (req, res) => {
  const rawCode = typeof req.body.ticket_code === 'string' ? req.body.ticket_code.trim() : '';
  if (!rawCode) return res.status(400).json({ error: 'Kode QR wajib diisi.' });
  const ticketCode = rawCode.replace(/^rmc-ticket:/i, '').trim().toUpperCase();
  const checkIn = db.transaction(() => {
    const ticket = db.prepare(`
    SELECT ct.*, p.kode_urut, p.status_bayar, e.title AS event_title,
           e.event_date, kl.jenis_burung, kl.kelas, kl.gantangan
    FROM class_tickets ct
    JOIN pesanan p ON p.id = ct.order_id
    JOIN events e ON e.id = ct.event_id
    JOIN kelas_lomba kl ON kl.id = ct.class_id
    WHERE ct.ticket_code = ?
    `).get(ticketCode);
    if (!ticket) return { error: 'QR tidak dikenal atau tiket tidak valid.', status: 404 };
    if (ticket.checked_in_at) return { error: `${ticket.owner_name || 'Peserta'} sudah check-in.`, code: 'ALREADY_CHECKED_IN', ticket, status: 409 };
    if (ticket.status_bayar !== 'LUNAS') return { error: 'Tiket belum lunas dan tidak dapat digunakan untuk check-in.', status: 409 };
    const today = currentJakartaDate();
    if (today < ticket.event_date) return { error: `Belum waktunya check-in. Event ${ticket.event_title} berlangsung pada ${ticket.event_date}.`, code: 'EVENT_NOT_STARTED', ticket, status: 409 };
    const checkedAt = new Date().toISOString();
    const updated = db.prepare('UPDATE class_tickets SET checked_in_at = ?, checked_in_by = ? WHERE id = ? AND checked_in_at IS NULL').run(checkedAt, req.user.id, ticket.id);
    if (!updated.changes) {
      const current = db.prepare('SELECT checked_in_at, checked_in_by FROM class_tickets WHERE id = ?').get(ticket.id);
      return { error: `${ticket.owner_name || 'Peserta'} sudah check-in.`, code: 'ALREADY_CHECKED_IN', ticket: { ...ticket, ...current }, status: 409 };
    }
    writeAudit(req, 'ticket', ticket.id, 'TICKET_CHECKED_IN', { ticket_code: ticket.ticket_code, owner_name: ticket.owner_name, order_code: ticket.kode_urut });
    return { ticket: { ...ticket, checked_in_at: checkedAt, checked_in_by: req.user.id } };
  });
  const result = checkIn.immediate();
  if (result.error) return res.status(result.status).json({ error: result.error, code: result.code, ticket: result.ticket });
  res.json({ success: true, ...result });
});

app.get('/api/admin/check-ins', requireRole('admin'), (req, res) => {
  const eventId = req.query.event_id === undefined ? null : Number(req.query.event_id);
  if (eventId !== null && (!Number.isSafeInteger(eventId) || eventId < 1 || !db.prepare('SELECT id FROM events WHERE id = ?').get(eventId))) {
    return res.status(404).json({ error: 'Event riwayat check-in tidak ditemukan.' });
  }
  const rows = db.prepare(`
    SELECT ct.ticket_code, ct.owner_name, ct.gantangan, ct.checked_in_at,
           u.display_name AS checked_in_by_name, e.id AS event_id, e.title AS event_title,
           e.event_date, kl.jenis_burung, kl.kelas, p.kode_urut
    FROM class_tickets ct
    JOIN events e ON e.id = ct.event_id
    JOIN kelas_lomba kl ON kl.id = ct.class_id
    JOIN pesanan p ON p.id = ct.order_id
    LEFT JOIN users u ON u.id = ct.checked_in_by
    WHERE ct.checked_in_at IS NOT NULL AND (? IS NULL OR e.id = ?)
    ORDER BY ct.checked_in_at DESC LIMIT 200
  `).all(eventId, eventId);
  res.json(rows);
});

app.get('/api/pesanan', requireAuth, (req, res) => {
  releaseExpiredOrders();
  const proofTimeoutMinutes = getProofUploadTimeoutMinutes();
  const eventId = req.query.event_id !== undefined ? resolveEventId(req.query.event_id) : null;
  if (req.query.event_id !== undefined && !eventId) return res.status(404).json({ error: 'Event tidak ditemukan.' });

  const rows = req.user.role === 'admin'
    ? (eventId
      ? db.prepare('SELECT p.*, e.title AS event_title, e.event_date AS event_date, e.location AS event_location, e.start_time AS event_start, e.catatan_event AS event_notes, e.banner_data AS event_banner_data FROM pesanan p LEFT JOIN events e ON e.id = p.event_id WHERE p.event_id = ? ORDER BY p.id DESC').all(eventId)
      : db.prepare('SELECT p.*, e.title AS event_title, e.event_date AS event_date, e.location AS event_location, e.start_time AS event_start, e.catatan_event AS event_notes, e.banner_data AS event_banner_data FROM pesanan p LEFT JOIN events e ON e.id = p.event_id ORDER BY p.id DESC').all())
    : db.prepare('SELECT p.*, e.title AS event_title, e.event_date AS event_date, e.location AS event_location, e.start_time AS event_start, e.catatan_event AS event_notes, e.banner_data AS event_banner_data FROM pesanan p LEFT JOIN events e ON e.id = p.event_id WHERE p.user_id = ? ORDER BY p.id DESC').all(req.user.id);

  const masterClassMetadata = db.prepare('SELECT sesi, waktu, keterangan FROM kelas_lomba WHERE id = ? AND event_id = ?');
  const resolveMetadata = (...values) => {
    const value = values.find((candidate) => {
      const text = String(candidate ?? '').trim();
      return text && !/^[-–—]+$/.test(text);
    });
    return value === undefined ? '' : String(value).trim();
  };
  res.json(rows.map((order) => {
    const ticketNumbers = JSON.parse(order.nomor_tiket || '[]');
    const checkedTickets = db.prepare('SELECT ticket_code, owner_name, checked_in_at, checked_in_by FROM class_tickets WHERE order_id = ?').all(order.id);
    const checkedByCode = new Map(checkedTickets.map((ticket) => [ticket.ticket_code, ticket]));
    const createdAtValue = String(order.created_at || '').trim();
    const createdAtTimestamp = /([zZ]|[+-]\d{2}:?\d{2})$/.test(createdAtValue) ? createdAtValue : `${createdAtValue.replace(' ', 'T')}Z`;
    const createdAt = new Date(createdAtTimestamp).getTime();
    let kaseraPaymentData = {};
    try { kaseraPaymentData = JSON.parse(order.kasera_payment_data || '{}'); } catch (error) { kaseraPaymentData = {}; }
    const kaseraExpiryDeadline = order.metode_pembayaran === 'kasera'
      ? parseKaseraExpiryTimestamp(kaseraPaymentData.expires_at) || (Number.isFinite(createdAt) ? createdAt + 60 * 60 * 1000 : null)
      : null;
    const detailItems = JSON.parse(order.detail_items || '[]').map((item) => {
      const master = masterClassMetadata.get(Number(item.id), order.event_id) || {};
      return {
        ...item,
        sesi: resolveMetadata(item.sesi, item.session, master.sesi),
        waktu: resolveMetadata(item.waktu, item.jadwal, item.jam, item.schedule, master.waktu),
        keterangan: resolveMetadata(item.keterangan, item.catatan, item.hadiah, master.keterangan)
      };
    });
    return {
      ...order,
      proof_timeout_minutes: proofTimeoutMinutes,
      proof_deadline: Number.isFinite(createdAt) ? createdAt + proofTimeoutMinutes * 60 * 1000 : null,
      kasera_payment_data: kaseraPaymentData,
      kasera_expiry_deadline: kaseraExpiryDeadline,
      detail_items: detailItems,
      ticket_numbers: ticketNumbers.map((ticket) => ({ ...ticket, ...(checkedByCode.get(ticket.ticket_code) || {}) }))
    };
  }));
});

function describeKaseraError(responseBody, responseText) {
  const details = [
    responseBody?.message,
    responseBody?.error_description,
    responseBody?.detail,
    responseBody?.errors,
    responseBody?.validation_errors,
    responseBody?.error?.message,
    responseBody?.error
  ].find((value) => value !== undefined && value !== null && value !== '');
  if (typeof details === 'string') return details.slice(0, 2000);
  if (details !== undefined) {
    try { return JSON.stringify(details).slice(0, 2000); }
    catch (error) { return String(details).slice(0, 2000); }
  }
  return String(responseText || '').trim().slice(0, 2000);
}

async function createKaseraTransaction(order) {
  const kasera = readPaymentMethods().kasera;
  const amount = Number(order.total_bayar);
  const orderCode = typeof order.kode_urut === 'string' ? order.kode_urut.trim() : '';
  const description = orderCode ? `Pesanan ${orderCode}` : '';
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Nominal transaksi Kasera harus berupa angka bulat positif.');
  if (!orderCode || !description.trim()) {
    throw new Error('Kode dan deskripsi pesanan wajib valid sebelum dikirim ke Kasera.');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  const payload = {
    amount,
    description
  };
  const payloadJson = JSON.stringify(payload);
  const payloadFingerprint = crypto.createHash('sha256').update(payloadJson).digest('hex').slice(0, 24);
  const idempotencyKey = `${orderCode}-${payloadFingerprint}`;
  try {
    const response = await fetch('https://pay.kasera.id/v1/transactions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${kasera.api_key}`, 'Idempotency-Key': idempotencyKey, 'Content-Type': 'application/json' },
      body: payloadJson,
      signal: controller.signal
    });
    const responseText = await response.text();
    let responseBody;
    try { responseBody = JSON.parse(responseText); }
    catch (error) { responseBody = null; }
    if (responseBody) {
      const safeResponseJson = JSON.stringify(redactKaseraResponse(responseBody));
      console.info(`Respons JSON Kasera untuk ${orderCode}:`, safeResponseJson.slice(0, 10000));
    }
    if (!response.ok) {
      const detail = describeKaseraError(responseBody, responseText);
      console.error(`Kasera merespons HTTP ${response.status} untuk pesanan ${orderCode}:`, detail || '(tanpa detail respons)');
      throw new Error(`Kasera merespons HTTP ${response.status}.${detail ? ` Detail: ${detail}` : ''}`);
    }
    const data = responseBody?.data || responseBody?.result || responseBody;
    const paymentData = safeKaseraPaymentData(responseBody);
    const transaction = data?.transaction && typeof data.transaction === 'object' ? data.transaction : responseBody?.transaction || {};
    const transactionId = String(data?.transaction_id || transaction.transaction_id || transaction.id || data?.id || responseBody?.transaction_id || responseBody?.id || '');
    const payreqId = String(data?.payreq_id || transaction.payreq_id || data?.payment_request_id || responseBody?.payreq_id || '');
    const externalId = String(data?.external_id || transaction.external_id || responseBody?.external_id || '');
    const checkoutUrl = String(data?.checkout_url || data?.payment_url || data?.redirect_url || data?.url || paymentData.payment_url || paymentData.checkout_url || '');
    if (!transactionId && !payreqId && !checkoutUrl && !paymentData.qris_url && !paymentData.qris_string && !paymentData.payment_number) {
      throw new Error('Respons Kasera tidak berisi data pembayaran yang dapat digunakan.');
    }
    db.prepare(`UPDATE pesanan SET kasera_transaction_id = ?, kasera_external_id = ?, kasera_payreq_id = ?, kasera_checkout_url = ?, kasera_payment_data = ? WHERE id = ?`)
      .run(transactionId, externalId, payreqId, checkoutUrl, JSON.stringify(paymentData), order.id);
    return { ...order, kasera_transaction_id: transactionId, kasera_external_id: externalId, kasera_payreq_id: payreqId, kasera_checkout_url: checkoutUrl, kasera_payment_data: paymentData, kasera_expiry_deadline: parseKaseraExpiryTimestamp(paymentData.expires_at) || Date.now() + 60 * 60 * 1000 };
  } finally {
    clearTimeout(timeout);
  }
}

app.post('/api/pesanan', requireRole('buyer', 'admin'), async (req, res) => {
  releaseExpiredOrders();
  const eventId = resolveEventId(req.body.event_id);
  if (!eventId) return res.status(404).json({ error: 'Event tidak ditemukan.' });

  const namaPemesan = typeof req.body.nama_pemesan === 'string' ? req.body.nama_pemesan.trim() : '';
  const noWa = typeof req.body.no_wa === 'string' ? req.body.no_wa.trim() : '';
  const afiliasi = typeof req.body.afiliasi === 'string' ? req.body.afiliasi.trim() : typeof req.body.alamat === 'string' ? req.body.alamat.trim() : '';
  const metodePembayaran = typeof req.body.metode_pembayaran === 'string' ? req.body.metode_pembayaran.trim() : '';
  const bayarNanti = req.body.bayar_nanti === true;
  if (!namaPemesan) return res.status(400).json({ error: 'Nama pemesan wajib diisi manual.' });
  const allowedPaymentMethods = req.user.role === 'admin' ? ['cash', 'qris', 'bank', 'gateway', 'kasera'] : ['qris', 'bank', 'gateway', 'kasera'];
  if (!bayarNanti && !allowedPaymentMethods.includes(metodePembayaran)) return res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
  if (bayarNanti && metodePembayaran && !allowedPaymentMethods.includes(metodePembayaran)) return res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
  const kaseraSettings = readPaymentMethods().kasera;
  if (metodePembayaran === 'kasera' && !bayarNanti && (!kaseraSettings?.enabled || !kaseraSettings.api_key)) return res.status(400).json({ error: 'Kasera Pay belum aktif atau API Key belum dikonfigurasi.' });

  const quantities = Array.isArray(req.body.items)
    ? req.body.items.map((item) => [Number(item?.id), Number(item?.quantity)])
    : [];
  if (!quantities.length || quantities.some(([id, quantity]) => !Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(quantity) || quantity < 1)) {
    return res.status(400).json({ error: 'Daftar tiket tidak valid.' });
  }

  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
  if (!event || event.is_archived) return res.status(404).json({ error: 'Event tidak ditemukan.' });

  try {
    const createOrder = db.transaction(() => {
      const classes = db.prepare(`
        SELECT id, no_urut, jenis_burung, kelas, harga, gantangan, kuota_total, kuota_tersisa, sesi, waktu, keterangan
        FROM kelas_lomba WHERE id = ? AND event_id = ?
      `);
      const reserveQuota = db.prepare(`
        UPDATE kelas_lomba SET kuota_tersisa = kuota_tersisa - ?
        WHERE id = ? AND event_id = ? AND kuota_tersisa >= ?
      `);
      const detailItems = [];
      for (let itemIndex = 0; itemIndex < quantities.length; itemIndex += 1) {
        const [id, quantity] = quantities[itemIndex];
        const requestItem = req.body.items[itemIndex];
        const slots = Array.isArray(requestItem?.slots) ? requestItem.slots.map((slot, index) => ({
          slot: index + 1,
          nama_pemilik: typeof slot?.nama_pemilik === 'string' ? slot.nama_pemilik.trim() : '',
          nomor_wa: typeof slot?.nomor_wa === 'string' ? slot.nomor_wa.trim() : '',
          keterangan: typeof slot?.keterangan === 'string' ? slot.keterangan.trim() : ''
        })) : [];
        if (slots.length !== quantity || slots.some((slot) => !slot.nama_pemilik)) {
          throw Object.assign(new Error('Nama pemilik setiap slot tiket wajib diisi.'), { status: 400 });
        }
        if (slots.some((slot) => !slot.keterangan)) {
          throw Object.assign(new Error('Alamat / SF / BC setiap slot tiket wajib diisi.'), { status: 400 });
        }
        const eventClass = classes.get(id, eventId);
        if (!eventClass) throw Object.assign(new Error('Kelas tidak tersedia pada event ini.'), { status: 400 });
        if (reserveQuota.run(quantity, id, eventId, quantity).changes === 0) {
          throw Object.assign(new Error(`Kuota ${eventClass.jenis_burung} - ${eventClass.kelas} tidak mencukupi.`), { status: 409 });
        }
        detailItems.push({ ...eventClass, quantity, subtotal: Number(eventClass.harga) * quantity, slots });
      }

      const totalTiket = detailItems.reduce((sum, item) => sum + item.quantity, 0);
      const totalBayar = detailItems.reduce((sum, item) => sum + item.subtotal, 0);
      const expiresAt = Date.now() + event.hold_minutes * 60 * 1000;
      const next = db.prepare(`
        SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'pesanan'), 0) + 1 AS next
      `).get().next;
      const kodeUrut = `RMC-${String(next).padStart(3, '0')}`;
      const isAdminCash = req.user.role === 'admin' && metodePembayaran === 'cash' && !bayarNanti;
      const isBayarNanti = bayarNanti === true;
      const result = db.prepare(`
        INSERT INTO pesanan (event_id, user_id, kode_urut, nama_pemesan, no_wa, afiliasi, total_tiket, total_bayar, detail_items, expires_at, metode_pembayaran, payment_state, status_bayar, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(eventId, req.user.id, kodeUrut, namaPemesan, noWa, afiliasi, totalTiket, totalBayar, JSON.stringify(detailItems), expiresAt, metodePembayaran, isBayarNanti ? 'MENUNGGU_BAYAR_NANTI' : isAdminCash ? 'DISETUJUI' : metodePembayaran === 'kasera' ? 'MENUNGGU_PEMBAYARAN' : 'BELUM_BAYAR', isBayarNanti ? 'PENDING' : isAdminCash ? 'LUNAS' : metodePembayaran === 'kasera' ? 'PENDING' : 'BELUM LUNAS', new Date().toISOString());
      if (req.user.role === 'buyer') db.prepare('UPDATE users SET display_name = ?, no_wa = ? WHERE id = ?').run(namaPemesan, noWa, req.user.id);
      let ticketNumbers = [];
      if (isAdminCash) ticketNumbers = allocateOrderTickets(Number(result.lastInsertRowid), eventId, detailItems);
      if (ticketNumbers.length) db.prepare('UPDATE pesanan SET nomor_tiket = ?, nomor_gantangan = ? WHERE id = ?').run(JSON.stringify(ticketNumbers), [...new Set(ticketNumbers.map((ticket) => ticket.gantangan))].join(', '), Number(result.lastInsertRowid));
      writeAudit(req, 'order', result.lastInsertRowid, 'ORDER_CREATED', { event_id: eventId, kode_urut: kodeUrut, total_tiket: totalTiket, total_bayar: totalBayar, expires_at: expiresAt, status_bayar: isBayarNanti ? 'PENDING' : isAdminCash ? 'LUNAS' : 'BELUM LUNAS', metode_pembayaran: metodePembayaran, bayar_nanti: isBayarNanti });
      return { id: Number(result.lastInsertRowid), event_id: eventId, event_title: event.title, kode_urut: kodeUrut, nama_pemesan: namaPemesan, no_wa: noWa, afiliasi, total_tiket: totalTiket, total_bayar: totalBayar, status_bayar: isBayarNanti ? 'PENDING' : isAdminCash ? 'LUNAS' : metodePembayaran === 'kasera' ? 'PENDING' : 'BELUM LUNAS', expires_at: expiresAt, metode_pembayaran: metodePembayaran, detail_items: detailItems, ticket_numbers: ticketNumbers };
    });

    let order = createOrder();
    if (metodePembayaran === 'kasera' && !bayarNanti) {
      try {
        order = await createKaseraTransaction(order);
      } catch (error) {
        console.error(`Gagal membuat transaksi Kasera ${order.kode_urut}:`, error);
        db.prepare("UPDATE pesanan SET payment_state = 'GAGAL' WHERE id = ? AND status_bayar <> 'LUNAS'").run(order.id);
        return res.status(502).json({ error: `Transaksi Kasera belum dapat dibuat. Periksa riwayat pesanan sebelum mencoba kembali. ${error.message}` });
      }
    }
    if (order.status_bayar !== 'LUNAS') notifyOrderWhatsApp(order.id, 'order_created');
    else notifyOrderWhatsApp(order.id, 'paid');
    res.status(201).json(order);
  } catch (error) {
    console.error('Gagal menyimpan pesanan:', error);
    res.status(error.status || 500).json({ error: error.status ? error.message : `Pesanan gagal disimpan: ${error.message}` });
  }
});

app.post('/api/pesanan/:id/bukti', requireRole('buyer'), (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId < 1) return res.status(400).json({ error: 'ID pesanan tidak valid.' });
  try { releaseExpiredOrders(); }
  catch (error) {
    console.error(`Gagal memeriksa kedaluwarsa sebelum unggah bukti pesanan ${orderId}:`, error);
    return res.status(500).json({ error: `Gagal memeriksa batas waktu upload: ${error.message}` });
  }
  const note = typeof req.body.catatan_transfer === 'string' ? req.body.catatan_transfer.trim() : '';
  const proof = typeof req.body.bukti_transfer === 'string' ? req.body.bukti_transfer : '';
  if (note.length > 2000) return res.status(400).json({ error: 'Catatan maksimal 2.000 karakter.' });
  if (proof && (proof.length > 2_800_000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(proof))) {
    return res.status(400).json({ error: 'Bukti harus berupa gambar JPG, PNG, atau WebP maksimal 2 MB.' });
  }
  if (!note && !proof) return res.status(400).json({ error: 'Isi catatan atau pilih gambar bukti transfer.' });
  const order = db.prepare('SELECT user_id, status_bayar, kode_urut, metode_pembayaran FROM pesanan WHERE id = ?').get(orderId);
  if (!order || order.user_id !== req.user.id) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
  if (order.metode_pembayaran === 'kasera') return res.status(409).json({ error: 'Pembayaran Kasera Pay diverifikasi otomatis dan tidak menerima bukti transfer manual.' });
  if (order.status_bayar === 'BATAL') return res.status(409).json({ error: 'Pesanan batal tidak dapat dikonfirmasi.' });
  if (!['BELUM LUNAS', 'PENDING'].includes(order.status_bayar)) return res.status(409).json({ error: 'Bukti transfer hanya dapat dikirim untuk pesanan yang belum lunas.' });
  db.prepare(`
    UPDATE pesanan SET
      status_bayar = CASE WHEN ? <> '' THEN 'PENDING' ELSE status_bayar END,
      catatan_transfer = ?, bukti_transfer = ?,
      payment_state = CASE WHEN ? <> '' THEN 'MENUNGGU_KONFIRMASI' ELSE payment_state END
    WHERE id = ?
  `).run(proof, note, proof, proof, orderId);
  writeAudit(req, 'order', orderId, 'ORDER_PROOF_SUBMITTED', { kode_urut: order.kode_urut, has_note: Boolean(note), has_proof: Boolean(proof) });
  res.json({ success: true });
});

function allocateOrderTickets(orderId, eventId, detailItems) {
  const ensureSequence = db.prepare('INSERT OR IGNORE INTO class_ticket_sequences (class_id, next_no) VALUES (?, 1)');
  const nextTicket = db.prepare('SELECT next_no FROM class_ticket_sequences WHERE class_id = ?');
  const advanceSequence = db.prepare('UPDATE class_ticket_sequences SET next_no = ? WHERE class_id = ?');
  const insertTicket = db.prepare(`
    INSERT INTO class_tickets (order_id, event_id, class_id, ticket_no, ticket_code, gantangan, owner_name)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const allocated = [];
  for (const item of detailItems) {
    ensureSequence.run(item.id);
    let number = nextTicket.get(item.id).next_no;
    advanceSequence.run(number + item.quantity, item.id);
    for (let index = 0; index < item.quantity; index += 1) {
      const ticketCode = `E${eventId}-${item.gantangan}-${String(item.no_urut).padStart(2, '0')}-${String(number).padStart(3, '0')}`;
      const ownerName = item.slots?.[index]?.nama_pemilik || '';
      insertTicket.run(orderId, eventId, item.id, number, ticketCode, item.gantangan, ownerName);
      allocated.push({ class_id: item.id, gantangan: item.gantangan, ticket_no: number, ticket_code: ticketCode, owner_name: ownerName });
      number += 1;
    }
  }
  return allocated;
}

app.patch('/api/pesanan/:id/status', requireRole('admin'), (req, res) => {
  try { releaseExpiredOrders(); }
  catch (error) {
    console.error('Gagal memproses pesanan kedaluwarsa sebelum perubahan status:', error);
    return res.status(500).json({ error: `Gagal memproses pesanan kedaluwarsa: ${error.message}` });
  }
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId < 1) return res.status(400).json({ error: 'ID pesanan tidak valid.' });
  const status = typeof req.body?.status_bayar === 'string' ? req.body.status_bayar.trim().toUpperCase() : '';
  if (!['LUNAS', 'BELUM LUNAS', 'PENDING', 'DITOLAK', 'BATAL'].includes(status)) return res.status(400).json({ error: 'Status pembayaran tidak valid.' });
  const rejectionReason = typeof req.body?.payment_rejection_reason === 'string' ? req.body.payment_rejection_reason.trim() : '';
  if (status === 'DITOLAK' && !rejectionReason) return res.status(400).json({ error: 'Alasan penolakan wajib diisi.' });
  if (rejectionReason.length > 1000) return res.status(400).json({ error: 'Alasan penolakan maksimal 1.000 karakter.' });
  const updateStatus = db.transaction(() => {
    const order = db.prepare('SELECT event_id, user_id, kode_urut, detail_items, status_bayar, nomor_tiket FROM pesanan WHERE id = ?').get(orderId);
    if (!order) return { error: 'Pesanan tidak ditemukan.', status: 404 };
    if (order.status_bayar === 'BATAL' && status !== 'BATAL') return { error: 'Pesanan batal tidak dapat diaktifkan kembali.', status: 409 };
    if (order.status_bayar === 'DITOLAK' && ['LUNAS', 'BELUM LUNAS', 'PENDING'].includes(status)) {
      return { error: 'Pesanan yang ditolak tidak dapat diaktifkan kembali.', status: 409 };
    }
    let detailItems;
    let ticketNumbers;
    try {
      detailItems = JSON.parse(order.detail_items || '[]');
      ticketNumbers = JSON.parse(order.nomor_tiket || '[]');
    } catch (error) {
      return { error: 'Data rincian atau nomor tiket pesanan tidak valid.', status: 409 };
    }
    if (!Array.isArray(detailItems) || !detailItems.length || !Array.isArray(ticketNumbers) || ticketNumbers.some((ticket) => !ticket || typeof ticket !== 'object')) {
      return { error: 'Format rincian atau nomor tiket pesanan tidak valid.', status: 409 };
    }
    if (detailItems.some((item) => !item || typeof item !== 'object' || !Number.isSafeInteger(Number(item.id)) || Number(item.id) < 1 || !Number.isSafeInteger(Number(item.quantity)) || Number(item.quantity) < 1)) {
      return { error: 'Rincian kelas atau jumlah tiket pesanan tidak valid.', status: 409 };
    }
    if (status === order.status_bayar) return { status_bayar: status, changed: false, ticket_numbers: ticketNumbers, nomor_gantangan: [...new Set(ticketNumbers.map((ticket) => ticket.gantangan).filter(Boolean))].join(', ') };

    if (status === 'LUNAS' && order.status_bayar !== 'LUNAS') {
      const getEventClass = db.prepare('SELECT id, no_urut, jenis_burung, kelas, harga, gantangan FROM kelas_lomba WHERE id = ? AND event_id = ?');
      const allocationItems = [];
      for (const item of detailItems) {
        const quantity = Number(item.quantity);
        if (!Array.isArray(item.slots) || item.slots.length !== quantity || item.slots.some((slot) => !slot || typeof slot.nama_pemilik !== 'string' || !slot.nama_pemilik.trim())) {
          return { error: 'Data pemilik slot tiket tidak lengkap; pembayaran belum dikonfirmasi.', status: 409 };
        }
        const eventClass = getEventClass.get(Number(item.id), order.event_id);
        if (!eventClass) return { error: `Kelas tiket ${item.id} tidak ditemukan pada event pesanan.`, status: 409 };
        allocationItems.push({ ...eventClass, quantity, slots: item.slots });
      }
      ticketNumbers = allocateOrderTickets(orderId, order.event_id, allocationItems);
    }
    if (['BATAL', 'DITOLAK'].includes(status) && !['BATAL', 'DITOLAK'].includes(order.status_bayar)) {
      const restoreQuota = db.prepare(`
        UPDATE kelas_lomba SET kuota_tersisa = MIN(kuota_total, kuota_tersisa + ?)
        WHERE id = ? AND event_id = ?
      `);
      for (const item of detailItems) {
        if (restoreQuota.run(Number(item.quantity), Number(item.id), order.event_id).changes !== 1) {
          throw Object.assign(new Error(`Kuota kelas ${item.id} tidak dapat dikembalikan.`), { status: 409 });
        }
      }
      db.prepare('DELETE FROM class_tickets WHERE order_id = ?').run(orderId);
      ticketNumbers = [];
    } else if (status === 'BELUM LUNAS' && order.status_bayar === 'LUNAS') {
      db.prepare('DELETE FROM class_tickets WHERE order_id = ?').run(orderId);
      ticketNumbers = [];
    }
    const gantangan = [...new Set(ticketNumbers.map((ticket) => ticket.gantangan))].join(', ');
    db.prepare("UPDATE pesanan SET status_bayar = ?, nomor_gantangan = ?, nomor_tiket = ?, payment_state = ?, payment_rejection_reason = ? WHERE id = ?")
      .run(status, gantangan, JSON.stringify(ticketNumbers), status === 'LUNAS' ? 'DISETUJUI' : status === 'DITOLAK' || status === 'BATAL' ? 'DITOLAK' : 'MENUNGGU_KONFIRMASI', status === 'DITOLAK' ? rejectionReason : status === 'BATAL' ? 'Pembayaran ditolak panitia' : '', orderId);
    if (status === 'LUNAS' && order.status_bayar !== 'LUNAS') {
      const ticketText = ticketNumbers.map((ticket) => ticket.ticket_code).join(', ');
      const notificationUser = order.user_id && db.prepare('SELECT id FROM users WHERE id = ?').get(order.user_id);
      if (notificationUser) {
        db.prepare(`
          INSERT INTO notifications (user_id, order_id, type, title, message)
          VALUES (?, ?, 'PAYMENT_CONFIRMED', ?, ?)
        `).run(notificationUser.id, orderId, 'Pembayaran berhasil dikonfirmasi', `Pesanan ${order.kode_urut} sudah LUNAS.${ticketText ? ` Nomor tiket: ${ticketText}` : ''}`);
      }
    }
    writeAudit(req, 'order', orderId, 'ORDER_STATUS_CHANGED', {
      kode_urut: order.kode_urut,
      from: order.status_bayar,
      to: status,
      ticket_codes: ticketNumbers.map((ticket) => ticket.ticket_code)
    });
    return { status_bayar: status, changed: true, ticket_numbers: ticketNumbers, nomor_gantangan: gantangan };
  });
  let result;
  try { result = updateStatus.immediate(); }
  catch (error) {
    console.error(`Gagal memperbarui status pesanan ${orderId}:`, error);
    const errorStatus = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
    return res.status(errorStatus).json({ error: errorStatus === 500 ? `Gagal memperbarui status pesanan: ${error.message}` : error.message });
  }
  if (result.error) return res.status(result.status).json({ error: result.error });
  if (result.changed && status === 'LUNAS') notifyOrderWhatsApp(orderId, 'paid');
  else if (result.changed && status === 'DITOLAK') notifyOrderWhatsApp(orderId, 'rejected', { reason: rejectionReason });
  else if (result.changed && status === 'BATAL') notifyOrderWhatsApp(orderId, 'cancelled');
  res.json({ success: true, ...result });
});

app.post('/api/pesanan/:id/cancel', requireRole('buyer', 'admin'), (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId < 1) return res.status(400).json({ error: 'ID pesanan tidak valid.' });
  const cancellationNote = typeof req.body?.catatan_pembatalan === 'string' ? req.body.catatan_pembatalan.trim() : '';
  if (cancellationNote.length > 500) return res.status(400).json({ error: 'Catatan pembatalan maksimal 500 karakter.' });
  try { releaseExpiredOrders(); }
  catch (error) {
    console.error(`Gagal memeriksa kedaluwarsa sebelum membatalkan pesanan ${orderId}:`, error);
    return res.status(500).json({ error: `Gagal memeriksa pesanan kedaluwarsa: ${error.message}` });
  }
  const cancelOrder = db.transaction(() => {
    const order = req.user.role === 'admin'
      ? db.prepare(`
          SELECT id, event_id, kode_urut, detail_items, status_bayar, bukti_transfer, catatan_transfer
          FROM pesanan WHERE id = ?
        `).get(orderId)
      : db.prepare(`
      SELECT id, event_id, kode_urut, detail_items, status_bayar, bukti_transfer, catatan_transfer
      FROM pesanan WHERE id = ? AND user_id = ?
      `).get(orderId, req.user.id);
    if (!order) return { error: 'Pesanan tidak ditemukan.', status: 404 };
    if (!['BELUM LUNAS', 'PENDING', 'LUNAS'].includes(order.status_bayar)) {
      return { error: 'Hanya pesanan belum lunas, pending, atau lunas yang dapat dibatalkan.', status: 409 };
    }
    if (order.status_bayar === 'LUNAS' && !cancellationNote) {
      return { error: 'Alasan pembatalan wajib diisi untuk pesanan LUNAS.', status: 400 };
    }
    if (order.status_bayar === 'LUNAS' && db.prepare('SELECT COUNT(*) AS count FROM class_tickets WHERE order_id = ? AND checked_in_at IS NOT NULL').get(orderId).count) {
      return { error: 'Pesanan sudah digunakan untuk check-in dan tidak dapat dibatalkan.', status: 409 };
    }
    let items;
    try { items = JSON.parse(order.detail_items || '[]'); }
    catch (error) { return { error: 'Rincian pesanan tidak valid; kuota belum diubah.', status: 409 }; }
    if (!Array.isArray(items) || !items.length || items.some((item) => !item || typeof item !== 'object' || !Number.isSafeInteger(Number(item.id)) || Number(item.id) < 1 || !Number.isSafeInteger(Number(item.quantity)) || Number(item.quantity) < 1)) {
      return { error: 'Rincian kuota pesanan tidak valid; kuota belum diubah.', status: 409 };
    }
    const restoreQuota = db.prepare(`
      UPDATE kelas_lomba SET kuota_tersisa = MIN(kuota_total, kuota_tersisa + ?)
      WHERE id = ? AND event_id = ?
    `);
    for (const item of items) {
      if (restoreQuota.run(Number(item.quantity), Number(item.id), order.event_id).changes !== 1) {
        throw Object.assign(new Error('Kelas pesanan tidak ditemukan; kuota belum diubah.'), { status: 409 });
      }
    }
    const savedReason = cancellationNote || 'Dibatalkan oleh pemesan';
    const refundRequired = order.status_bayar === 'LUNAS' || Boolean(order.bukti_transfer || order.catatan_transfer);
    db.prepare("UPDATE pesanan SET status_bayar = 'BATAL', nomor_gantangan = '', nomor_tiket = '[]', payment_state = 'DITOLAK', payment_rejection_reason = ?, catatan_pembatalan = ?, refund_status = ?, refund_updated_at = CASE WHEN ? = 1 THEN datetime('now', 'localtime') ELSE refund_updated_at END WHERE id = ?")
      .run(savedReason, savedReason, refundRequired ? 'PERLU_PENGEMBALIAN' : 'NONE', refundRequired ? 1 : 0, order.id);
    db.prepare('DELETE FROM class_tickets WHERE order_id = ?').run(order.id);
    writeAudit(req, 'order', order.id, 'ORDER_CANCELLED_BY_BUYER', { kode_urut: order.kode_urut, catatan_pembatalan: savedReason, returned_quota: true, refund_required: refundRequired });
    return { success: true, refund_status: refundRequired ? 'PERLU_PENGEMBALIAN' : 'NONE' };
  });
  let result;
  try { result = cancelOrder.immediate(); }
  catch (error) {
    console.error(`Gagal membatalkan pesanan ${orderId}:`, error);
    const errorStatus = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
    return res.status(errorStatus).json({ error: errorStatus === 500 ? `Gagal membatalkan pesanan: ${error.message}` : error.message });
  }
  if (result.error) return res.status(result.status).json({ error: result.error });
  notifyOrderWhatsApp(orderId, 'cancelled');
  res.json(result);
});

app.post('/api/pesanan/:id/refund', requireRole('buyer'), (req, res) => {
  const orderId = Number(req.params.id);
  const note = typeof req.body?.refund_note === 'string' ? req.body.refund_note.trim() : '';
  const account = typeof req.body?.refund_account === 'string' ? req.body.refund_account.trim() : '';
  if (!Number.isSafeInteger(orderId) || orderId < 1) return res.status(400).json({ error: 'ID pesanan tidak valid.' });
  if (note.length > 1000 || account.length > 240) return res.status(400).json({ error: 'Catatan maksimal 1.000 karakter dan rekening maksimal 240 karakter.' });
  const submitRefund = db.transaction(() => {
    const order = db.prepare('SELECT kode_urut, total_bayar, status_bayar, bukti_transfer, catatan_transfer, refund_status FROM pesanan WHERE id = ? AND user_id = ?').get(orderId, req.user.id);
    if (!order) return { error: 'Pesanan tidak ditemukan.', status: 404 };
    if (!['BATAL', 'DITOLAK'].includes(order.status_bayar)) return { error: 'Pengajuan pengembalian hanya tersedia untuk pesanan BATAL atau DITOLAK.', status: 409 };
    const hasTransferEvidence = Boolean(order.bukti_transfer || order.catatan_transfer);
    if (!hasTransferEvidence && order.refund_status !== 'PERLU_PENGEMBALIAN') return { error: 'Bukti atau catatan transfer tidak ditemukan pada pesanan ini.', status: 409 };
    if (!['NONE', 'PERLU_PENGEMBALIAN'].includes(order.refund_status || 'NONE')) return { error: 'Pengajuan pengembalian pesanan ini sudah tercatat.', status: 409 };
    db.prepare(`
      UPDATE pesanan SET refund_status = 'DIAJUKAN', refund_note = ?, refund_account = ?,
        refund_admin_note = '', refund_requested_at = datetime('now', 'localtime'), refund_updated_at = datetime('now', 'localtime')
      WHERE id = ? AND user_id = ? AND status_bayar IN ('BATAL', 'DITOLAK') AND refund_status IN ('NONE', 'PERLU_PENGEMBALIAN')
    `).run(note, account, orderId, req.user.id);
    writeAudit(req, 'order', orderId, 'REFUND_REQUESTED', { kode_urut: order.kode_urut, amount: order.total_bayar });
    return { success: true, refund_status: 'DIAJUKAN' };
  });
  try {
    const result = submitRefund.immediate();
    if (result.error) return res.status(result.status).json({ error: result.error });
    notifyOrderWhatsApp(orderId, 'refund_requested');
    res.json(result);
  } catch (error) {
    console.error(`Gagal mengajukan pengembalian pesanan ${orderId}:`, error);
    res.status(500).json({ error: `Gagal mengajukan pengembalian: ${error.message}` });
  }
});

app.patch('/api/pesanan/:id/refund', requireRole('admin'), (req, res) => {
  const orderId = Number(req.params.id);
  const status = typeof req.body?.refund_status === 'string' ? req.body.refund_status.trim().toUpperCase() : '';
  const note = typeof req.body?.refund_admin_note === 'string' ? req.body.refund_admin_note.trim() : '';
  if (!Number.isSafeInteger(orderId) || orderId < 1) return res.status(400).json({ error: 'ID pesanan tidak valid.' });
  if (!['DIPROSES', 'DIBAYARKAN', 'DITOLAK'].includes(status)) return res.status(400).json({ error: 'Status pengembalian tidak valid.' });
  if (note.length > 1000) return res.status(400).json({ error: 'Catatan admin maksimal 1.000 karakter.' });
  const updateRefund = db.transaction(() => {
    const order = db.prepare('SELECT kode_urut, status_bayar, bukti_transfer, catatan_transfer, refund_status FROM pesanan WHERE id = ?').get(orderId);
    if (!order) return { error: 'Pesanan tidak ditemukan.', status: 404 };
    if (!['BATAL', 'DITOLAK'].includes(order.status_bayar) || (!order.bukti_transfer && !order.catatan_transfer && order.refund_status !== 'PERLU_PENGEMBALIAN')) return { error: 'Pesanan ini tidak memenuhi syarat pengembalian.', status: 409 };
    const allowed = ['DIAJUKAN', 'PERLU_PENGEMBALIAN'].includes(order.refund_status)
      ? ['DIPROSES', 'DITOLAK']
      : order.refund_status === 'DIPROSES' ? ['DIBAYARKAN', 'DITOLAK'] : [];
    if (!allowed.includes(status)) return { error: `Perubahan status pengembalian ${order.refund_status} menjadi ${status} tidak diizinkan.`, status: 409 };
    db.prepare("UPDATE pesanan SET refund_status = ?, refund_admin_note = ?, refund_updated_at = datetime('now', 'localtime') WHERE id = ?")
      .run(status, note, orderId);
    writeAudit(req, 'order', orderId, 'REFUND_STATUS_CHANGED', { kode_urut: order.kode_urut, from: order.refund_status, to: status });
    return { success: true, refund_status: status };
  });
  try {
    const result = updateRefund.immediate();
    if (result.error) return res.status(result.status).json({ error: result.error });
    if (['DIPROSES', 'DIBAYARKAN'].includes(status)) notifyOrderWhatsApp(orderId, 'refund_processed');
    res.json(result);
  } catch (error) {
    console.error(`Gagal memperbarui pengembalian pesanan ${orderId}:`, error);
    res.status(500).json({ error: `Gagal memperbarui pengembalian: ${error.message}` });
  }
});

app.delete('/api/pesanan/:id', requireRole('admin'), (req, res) => {
  releaseExpiredOrders();
  const deleteOrder = db.transaction(() => {
    const order = db.prepare('SELECT event_id, kode_urut, detail_items, status_bayar FROM pesanan WHERE id = ?').get(Number(req.params.id));
    if (!order) return false;
    if (!['BATAL', 'DITOLAK'].includes(order.status_bayar)) {
      const restoreQuota = db.prepare(`
        UPDATE kelas_lomba SET kuota_tersisa = MIN(kuota_total, kuota_tersisa + ?)
        WHERE id = ? AND event_id = ?
      `);
      for (const item of JSON.parse(order.detail_items)) restoreQuota.run(item.quantity, item.id, order.event_id);
    }
    writeAudit(req, 'order', Number(req.params.id), 'ORDER_DELETED', { kode_urut: order.kode_urut, status: order.status_bayar, returned_quota: !['BATAL', 'DITOLAK'].includes(order.status_bayar) });
    db.prepare('DELETE FROM pesanan WHERE id = ?').run(Number(req.params.id));
    return true;
  });
  if (!deleteOrder()) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
  res.json({ success: true });
});

app.get('/api/rekap', requireRole('admin'), (_req, res) => {
  releaseExpiredOrders();
  const total = db.prepare(`
    SELECT
      COUNT(*) AS total_transaksi,
      COALESCE(SUM(total_tiket), 0) AS total_tiket,
      COALESCE(SUM(CASE WHEN status_bayar = 'LUNAS' THEN total_bayar ELSE 0 END), 0) AS dana_lunas,
      COALESCE(SUM(CASE WHEN status_bayar IN ('BELUM LUNAS', 'PENDING') THEN total_bayar ELSE 0 END), 0) AS dana_belum_lunas
    FROM pesanan
  `).get();
  res.json(total);
});

app.get('/api/rekap/kelas', requireRole('admin'), (_req, res) => {
  releaseExpiredOrders();
  const aggregate = new Map();
  const orders = db.prepare(`SELECT p.*, e.title AS event_title FROM pesanan p JOIN events e ON e.id = p.event_id ORDER BY p.id DESC`).all();
  for (const order of orders) {
    if (order.status_bayar !== 'LUNAS') continue;
    let items = [];
    try { items = JSON.parse(order.detail_items || '[]'); } catch (error) { items = []; }
    for (const item of items) {
      const classId = Number(item.id);
      if (!classId) continue;
      const key = `${order.event_id}:${classId}`;
      const current = aggregate.get(key) || {
        event_title: order.event_title,
        no_urut: Number(item.no_urut || 0),
        jenis_burung: item.jenis_burung || '-',
        kelas: item.kelas || '-',
        sesi: item.sesi || '',
        gantangan: item.gantangan || '-',
        tiket_terjual: 0,
        total_tagihan: 0,
        peserta: new Set(),
        pemilik_tiket: new Set()
      };
      current.tiket_terjual += Number(item.quantity || 0);
      current.total_tagihan += Number(item.subtotal || item.harga * item.quantity || 0);
      if (order.nama_pemesan) current.peserta.add(order.nama_pemesan);
      for (const slot of item.slots || []) if (slot.nama_pemilik) current.pemilik_tiket.add(slot.nama_pemilik);
      aggregate.set(key, current);
    }
  }
  const rows = [...aggregate.values()].map((row) => ({
    ...row,
    peserta: row.peserta.size,
    pemilik_tiket: [...row.pemilik_tiket]
  })).sort((a, b) => b.event_title.localeCompare(a.event_title, 'id') || a.no_urut - b.no_urut);
  res.json(rows);
});

app.get('/api/rekap/event/:id', requireRole('admin'), (req, res) => {
  releaseExpiredOrders();
  const eventId = Number(req.params.id);
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
  if (!event) return res.status(404).json({ error: 'Event tidak ditemukan.' });

  const classes = db.prepare(`
    SELECT id, no_urut, jenis_burung, kelas, harga, gantangan, kuota_total, kuota_tersisa
    FROM kelas_lomba WHERE event_id = ? ORDER BY no_urut
  `).all(eventId);

  const orders = db.prepare(`
    SELECT p.*, e.title AS event_title, u.address AS account_address
    FROM pesanan p JOIN events e ON e.id = p.event_id
    LEFT JOIN users u ON u.id = p.user_id
    WHERE p.event_id = ? ORDER BY p.id DESC
  `).all(eventId);

  const classSlots = classes.map((item) => {
    const slots = [];
    for (let slotNo = 1; slotNo <= item.kuota_total; slotNo += 1) {
      let occupied = null;
      for (const order of orders) {
        if (['BATAL', 'DITOLAK'].includes(order.status_bayar)) continue;
        const detail = JSON.parse(order.detail_items || '[]').find((detailItem) => Number(detailItem.id) === item.id);
        if (!detail) continue;
        const ticketNumbers = JSON.parse(order.nomor_tiket || '[]').filter((ticket) => Number(ticket.class_id) === item.id);
        const detailSlotIndex = slotNo;
        const slotOwner = detail.slots?.[detailSlotIndex - 1];
        if (slotOwner) {
          occupied = {
            nomor_slot: slotNo,
            nama_pemilik: slotOwner.nama_pemilik || '-',
            nomor_wa: slotOwner.nomor_wa || '-',
            keterangan: slotOwner.keterangan || '-',
            alamat: slotOwner.alamat || slotOwner.address || order.account_address || '',
            status_pembayaran: order.status_bayar,
            kode_pesanan: order.kode_urut,
            nama_pemesan: order.nama_pemesan,
            ticket_code: ticketNumbers[detailSlotIndex - 1]?.ticket_code || '-'
          };
          break;
        }
      }
      slots.push(occupied || { nomor_slot: slotNo, nama_pemilik: '-', nomor_wa: '-', keterangan: '-', alamat: '', status_pembayaran: 'KOSONG', kode_pesanan: '-', nama_pemesan: '-', ticket_code: '-' });
    }
    return { ...item, total_terjual: item.kuota_total - item.kuota_tersisa, slot: slots };
  });

  const summary = {
    total_tiket: orders.filter((order) => !['BATAL', 'DITOLAK'].includes(order.status_bayar)).reduce((sum, order) => sum + Number(order.total_tiket || 0), 0),
    sisa_slot: classes.reduce((sum, item) => sum + Number(item.kuota_tersisa || 0), 0),
    dana_lunas: orders.filter((order) => order.status_bayar === 'LUNAS').reduce((sum, order) => sum + Number(order.total_bayar || 0), 0),
    dana_belum_lunas: orders.filter((order) => ['BELUM LUNAS', 'PENDING'].includes(order.status_bayar)).reduce((sum, order) => sum + Number(order.total_bayar || 0), 0)
  };
  res.json({ event, summary, classes: classSlots });
});

app.get('/api/rekap/peserta', requireRole('admin'), (_req, res) => {
  releaseExpiredOrders();
  const rows = db.prepare(`
    SELECT
      e.title AS event_title,
      p.nama_pemesan,
      p.afiliasi,
      p.no_wa,
      MAX(p.created_at) AS tanggal,
      COUNT(*) AS total_transaksi,
      COALESCE(SUM(p.total_tiket), 0) AS total_tiket,
      COALESCE(SUM(CASE WHEN p.status_bayar = 'LUNAS' THEN p.total_bayar ELSE 0 END), 0) AS dana_lunas,
      COALESCE(SUM(CASE WHEN p.status_bayar IN ('BELUM LUNAS', 'PENDING') THEN p.total_bayar ELSE 0 END), 0) AS dana_belum_lunas
    FROM pesanan p
    JOIN events e ON e.id = p.event_id
    GROUP BY p.event_id, p.nama_pemesan, p.no_wa
    ORDER BY e.id DESC, p.nama_pemesan COLLATE NOCASE
  `).all();
  const ownerRows = db.prepare(`
    SELECT p.event_id, p.nama_pemesan, p.no_wa, p.detail_items
    FROM pesanan p
  `).all();
  const enrichedRows = rows.map((row) => {
    const names = [];
    for (const order of ownerRows) {
      const event = db.prepare('SELECT title FROM events WHERE id = ?').get(order.event_id);
      if (event?.title !== row.event_title || order.nama_pemesan !== row.nama_pemesan || (order.no_wa || '') !== (row.no_wa || '')) continue;
      for (const item of JSON.parse(order.detail_items || '[]')) {
        for (const slot of item.slots || []) if (slot.nama_pemilik) names.push(slot.nama_pemilik);
      }
    }
    return { ...row, pemilik_tiket: [...new Set(names)] };
  });
  res.json(enrichedRows);
});

app.use((error, req, res, next) => {
  console.error(`Unhandled ${req.method} ${req.originalUrl}`, error);
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
  if (req.originalUrl.startsWith('/api/')) {
    return res.status(status).json({
      error: status >= 500 ? 'Server gagal memproses permintaan. Rincian teknis dicatat di log server.' : error.message
    });
  }
  res.status(status).send('Terjadi kesalahan server.');
});

app.listen(port, () => {
  console.log(`RMC ARENA berjalan di http://localhost:${port}`);
});