const Database = require('better-sqlite3');
const path = require('path');
const db = new Database(path.join(__dirname,'../data/aha-words.sqlite'));
db.pragma('journal_mode = WAL');
try { db.exec('ALTER TABLE words ADD COLUMN definition TEXT'); } catch {}
db.exec(`CREATE TABLE IF NOT EXISTS words (id INTEGER PRIMARY KEY, word TEXT UNIQUE NOT NULL, sources TEXT NOT NULL DEFAULT '[]', rank INTEGER, phonetic TEXT, audio TEXT, meaning TEXT, part_of_speech TEXT, definition TEXT, examples TEXT NOT NULL DEFAULT '[]', enriched_at TEXT);
CREATE TABLE IF NOT EXISTS progress (word_id INTEGER PRIMARY KEY REFERENCES words(id), state TEXT NOT NULL DEFAULT 'new', due_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, interval_days REAL NOT NULL DEFAULT 0, ease REAL NOT NULL DEFAULT 2.5, reps INTEGER NOT NULL DEFAULT 0, lapses INTEGER NOT NULL DEFAULT 0, last_rating INTEGER, last_reviewed_at TEXT);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY, scenario TEXT NOT NULL, phrase TEXT NOT NULL, translation TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS session_progress (session_id INTEGER PRIMARY KEY REFERENCES sessions(id), completed_at TEXT NOT NULL);`);
try { db.exec('ALTER TABLE progress ADD COLUMN last_reviewed_at TEXT'); } catch {}
module.exports=db;
