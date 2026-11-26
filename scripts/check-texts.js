const Database = require('better-sqlite3');
const db = new Database('data/artpack.db');
const rows = db
  .prepare('SELECT lang, type, length(content) as len, edited_by_user FROM doc_texts WHERE pack_id = ? ORDER BY lang, type')
  .all('pack_7a5ddbc29e2443a3b77d9b4d');
console.log(rows);
