const Database = require('better-sqlite3');
const db = new Database('data/artpack.db');
console.log(db.prepare('SELECT id, status, stage, progress, error, generated_at FROM packs ORDER BY created_at DESC LIMIT 3').all());
console.log(db.prepare('SELECT lang, filename, size FROM pack_files').all());
