const Database = require('better-sqlite3');
const db = new Database('data/artpack.db');
const rows = db
  .prepare("SELECT lang, type, content FROM doc_texts WHERE pack_id = ? AND type = 'work_desc'")
  .all('pack_7a5ddbc29e2443a3b77d9b4d');
for (const row of rows) {
  console.log('===', row.lang, '===');
  console.log(row.content);
}
