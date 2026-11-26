const fs = require('node:fs');
const path = require('node:path');

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = [...walk('app'), ...walk('components')];
let changed = 0;
for (const file of files) {
  if (file.endsWith('LocaleSwitcher.tsx')) continue;
  const content = fs.readFileSync(file, 'utf8');
  if (!content.includes("from '@/lib/i18n'")) continue;
  fs.writeFileSync(file, content.replaceAll("from '@/lib/i18n'", "from '@/lib/i18n-server'"));
  changed += 1;
  console.log('updated', file);
}
console.log('total', changed);
