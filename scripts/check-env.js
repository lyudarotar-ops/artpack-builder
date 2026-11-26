const Database = require('better-sqlite3');
const db = new Database(':memory:');
db.exec('create table t(a integer)');
db.prepare('insert into t values (?)').run(1);
console.log('sqlite ok', db.prepare('select a from t').get());
