/**
 * Diagnostic script for the GigaChat connection.
 *
 * Loads `.env` from the project root (Next.js does this automatically, plain tsx does not),
 * then performs a real OAuth + completion round trip.
 * The key value is never printed: only the configuration state and the HTTP outcome.
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnv(file = path.join(process.cwd(), '.env')) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

async function main() {
  loadEnv();
  const { gigachatChat, gigachatConfigSummary, isGigaChatConfigured } = await import('../lib/gigachat');

  console.log('config:', gigachatConfigSummary());
  if (!isGigaChatConfigured()) {
    console.log('GIGACHAT_CRED не задан — приложение работает в демо-режиме.');
    return;
  }
  try {
    const result = await gigachatChat([{ role: 'user', content: 'Ответь одним словом: тест' }], {
      maxTokens: 20,
      temperature: 0.1,
    });
    console.log('ok, provider model:', result.model, 'chars:', result.content.length);
    console.log('usage:', result.usage);
  } catch (err) {
    console.log('error:', (err as Error).message);
  }
}

void main();
