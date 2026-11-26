const Database = require('better-sqlite3');
const db = new Database('data/artpack.db');
const packId = process.argv[2] || 'pack_7a5ddbc29e2443a3b77d9b4d';
const rows = db
  .prepare('SELECT type, lang, content, regeneration_style, edited_by_user FROM doc_texts WHERE pack_id = ?')
  .all(packId);
const bio = rows.find((r) => r.type === 'bio' && r.lang === 'ru');
console.log('bio style:', bio && bio.regeneration_style, 'edited:', bio && bio.edited_by_user);
console.log('livelier sentence present:', !!(bio && bio.content.includes('почти персонаж')));
console.log('bio length:', bio && bio.content.length);
