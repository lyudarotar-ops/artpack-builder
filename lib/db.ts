import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'artpack.db');

declare global {
  // eslint-disable-next-line no-var
  var __artpackDb: Database.Database | undefined;
}

function createSchema(db: Database.Database) {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    consent_at TEXT NOT NULL,
    subscription_status TEXT NOT NULL DEFAULT 'trial',
    subscription_until TEXT,
    storage_used INTEGER NOT NULL DEFAULT 0,
    locale TEXT NOT NULL DEFAULT 'ru',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    fio_full TEXT NOT NULL DEFAULT '',
    alias TEXT NOT NULL DEFAULT '',
    bio_source TEXT NOT NULL DEFAULT '',
    portfolio_url TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    language_pref TEXT NOT NULL DEFAULT 'ru',
    bio_answers TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS exhibitions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    year INTEGER,
    title TEXT NOT NULL DEFAULT '',
    venue TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'group'
  );

  CREATE TABLE IF NOT EXISTS education (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    year INTEGER,
    title TEXT NOT NULL DEFAULT '',
    place TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS grants (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    year INTEGER,
    title TEXT NOT NULL DEFAULT '',
    place TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS publications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    year INTEGER,
    title TEXT NOT NULL DEFAULT '',
    place TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS images (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    mime TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    size INTEGER NOT NULL,
    path TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS works (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    year INTEGER,
    medium TEXT NOT NULL DEFAULT '',
    width_cm REAL,
    height_cm REAL,
    price REAL,
    price_currency TEXT NOT NULL DEFAULT 'RUB',
    price_on_request INTEGER NOT NULL DEFAULT 0,
    collection TEXT NOT NULL DEFAULT '',
    image_id TEXT REFERENCES images(id) ON DELETE SET NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS packs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    languages TEXT NOT NULL,
    pdf_mode TEXT NOT NULL DEFAULT 'single',
    status TEXT NOT NULL DEFAULT 'draft',
    stage TEXT NOT NULL DEFAULT 'created',
    progress INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    generated_at TEXT,
    trial_flag INTEGER NOT NULL DEFAULT 1,
    facts_confirmed_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS doc_texts (
    id TEXT PRIMARY KEY,
    pack_id TEXT NOT NULL REFERENCES packs(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    lang TEXT NOT NULL,
    content TEXT NOT NULL,
    edited_by_user INTEGER NOT NULL DEFAULT 0,
    regeneration_style TEXT NOT NULL DEFAULT 'neutral',
    needs_review INTEGER NOT NULL DEFAULT 0,
    UNIQUE(pack_id, type, lang)
  );

  CREATE TABLE IF NOT EXISTS fact_locks (
    id TEXT PRIMARY KEY,
    pack_id TEXT NOT NULL REFERENCES packs(id) ON DELETE CASCADE,
    entity_ref TEXT NOT NULL,
    field TEXT NOT NULL,
    value_original TEXT NOT NULL,
    protected INTEGER NOT NULL DEFAULT 1,
    confirmed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS pack_files (
    id TEXT PRIMARY KEY,
    pack_id TEXT NOT NULL REFERENCES packs(id) ON DELETE CASCADE,
    lang TEXT NOT NULL,
    filename TEXT NOT NULL,
    path TEXT NOT NULL,
    size INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS email_log (
    id TEXT PRIMARY KEY,
    pack_id TEXT NOT NULL REFERENCES packs(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    email TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE,
    sent_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS billing_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    payload TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_works_user ON works(user_id, sort_order);
  CREATE INDEX IF NOT EXISTS idx_packs_user ON packs(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

  -- VK usage logs (written by lib/vk-log.ts, sent by scripts/vk-bot.ts)
  CREATE TABLE IF NOT EXISTS vk_usage_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    email TEXT NOT NULL,
    pack_id TEXT,
    doc_type TEXT NOT NULL,
    lang TEXT NOT NULL,
    model TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ok',
    error_message TEXT,
    created_at TEXT NOT NULL,
    sent_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_vk_logs_user ON vk_usage_logs(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_vk_logs_model ON vk_usage_logs(model, status);
  CREATE INDEX IF NOT EXISTS idx_vk_logs_pending ON vk_usage_logs(sent_at, created_at);

  -- Key/value store for bot runtime settings (resolved VK peer_id, etc.)
  CREATE TABLE IF NOT EXISTS vk_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `);

  // One-time migration: the press release document was removed from the pack.
  // Drop leftovers so old rows never reappear in exports or the editor.
  db.prepare("DELETE FROM doc_texts WHERE type = 'press'").run();
}

export function getDb(): Database.Database {
  if (global.__artpackDb) return global.__artpackDb;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  createSchema(db);
  global.__artpackDb = db;
  // Seed runs lazily to avoid circular imports at module load.
  const { ensureSeed } = require('./seed') as typeof import('./seed');
  ensureSeed(db);
  return db;
}

export function newId(prefix = ''): string {
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 24);
  return prefix ? `${prefix}_${id}` : id;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function dataDir(...parts: string[]): string {
  return path.join(DATA_DIR, ...parts);
}
