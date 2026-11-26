const Database = require('better-sqlite3');
const db = new Database('data/artpack.db');
const pack = db.prepare('SELECT id FROM packs ORDER BY created_at DESC LIMIT 1').get();
if (pack) {
  db.prepare('DELETE FROM doc_texts WHERE pack_id = ?').run(pack.id);
  db.prepare("UPDATE packs SET status = 'texts_ready', stage = 'texts_ready', progress = 100, error = NULL WHERE id = ?").run(pack.id);
  console.log('reset texts for', pack.id);
}
