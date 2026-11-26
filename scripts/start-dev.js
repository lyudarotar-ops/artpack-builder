const { spawn } = require('node:child_process');
const fs = require('node:fs');

const out = fs.openSync('dev.log', 'a');

function start(name, command) {
  const child = spawn('cmd.exe', ['/c', command], {
    detached: true,
    stdio: ['ignore', out, out],
    windowsHide: true,
  });
  child.unref();
  console.log(`${name} started, pid ${child.pid}`);
  return child;
}

start('dev server', 'npm run dev');
// VK bot is a no-op when VK_GROUP_ID / VK_GROUP_TOKEN are not set.
start('vk-bot', 'npx tsx scripts/vk-bot.ts');

console.log('logs: dev.log');
