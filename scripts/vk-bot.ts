/**
 * VK Long Poll bot — standalone process.
 *
 * Reads un-sent LLM usage records from SQLite (`vk_usage_logs`) and posts
 * formatted reports to the VK community every VK_SEND_INTERVAL ms.
 * Runs a Long Poll loop so the community answers `/stats` and learns the peer id.
 *
 * Run separately from Next.js:
 *   npx tsx scripts/vk-bot.ts
 *
 * Or via `node scripts/start-dev.js` which starts both processes.
 *
 * Recipient resolution (first non-empty wins):
 *   1. VK_PEER_ID from .env
 *   2. peer_id saved in `vk_settings` after someone wrote to the bot
 *   3. first community manager from groups.getMembers?filter=managers
 *
 * Environment:
 *   VK_GROUP_ID     — числовой ID сообщества (без минуса)
 *   VK_GROUP_TOKEN  — ключ доступа бота
 *   VK_PEER_ID      — кому слать (user_id или peer_id беседы); необязательно
 *   VK_SEND_INTERVAL — интервал отправки, мс (30000)
 *
 * Secrets are never logged.
 */
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';

// ─── Load .env (Next.js does this automatically, plain tsx does not) ─────────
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
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnv();

const VK_API_VERSION = '5.131';
const GROUP_ID = Number(process.env.VK_GROUP_ID) || 0;
const GROUP_TOKEN = (process.env.VK_GROUP_TOKEN || '').trim();
const ENV_PEER_ID = Number(process.env.VK_PEER_ID) || 0;
const SEND_INTERVAL_MS = Number(process.env.VK_SEND_INTERVAL) || 30_000;
const MAX_MESSAGE = 3800;

type LogRow = {
  id: string;
  user_id: string;
  email: string;
  pack_id: string | null;
  doc_type: string;
  lang: string;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  status: 'ok' | 'error';
  error_message: string | null;
  created_at: string;
};

// ─── DB (lazy, Node-only) ────────────────────────────────────────────────────
type VkLogModule = typeof import('../lib/vk-log');
let vkLog: VkLogModule | null = null;

async function dbModule(): Promise<VkLogModule> {
  if (!vkLog) vkLog = await import('../lib/vk-log');
  return vkLog;
}

function db() {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { getDb } = require('../lib/db') as typeof import('../lib/db');
  return getDb();
}

function pendingLogs(limit = 20): LogRow[] {
  return db()
    .prepare(
      `SELECT * FROM vk_usage_logs
       WHERE sent_at IS NULL
       ORDER BY created_at
       LIMIT ?`,
    )
    .all(limit) as LogRow[];
}

function markSent(ids: string[]): void {
  if (!ids.length) return;
  const stmt = db().prepare('UPDATE vk_usage_logs SET sent_at = ? WHERE id = ?');
  const now = new Date().toISOString();
  const tx = db().transaction((list: string[]) => {
    for (const id of list) stmt.run(now, id);
  });
  tx(ids);
}

// ─── VK HTTP helpers ─────────────────────────────────────────────────────────
function vkPost(
  host: string,
  pathName: string,
  params: Record<string, string>,
  timeout = 30_000,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const body = Buffer.from(new URLSearchParams(params).toString());
    const req = https.request(
      {
        hostname: host,
        port: 443,
        path: pathName,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': body.length,
        },
        timeout,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch {
            reject(new Error('VK: invalid JSON'));
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('VK: timeout')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function vkApi(
  method: string,
  params: Record<string, string>,
): Promise<{ response?: unknown; error?: { error_code?: number; error_msg?: string } }> {
  return (await vkPost('api.vk.com', `/method/${method}`, {
    ...params,
    access_token: GROUP_TOKEN,
    v: VK_API_VERSION,
  })) as { response?: unknown; error?: { error_code?: number; error_msg?: string } };
}

// ─── Recipient resolution ────────────────────────────────────────────────────
let resolvedPeerId = 0;

/** Warn about the same problem at most once per 5 minutes to keep the log readable. */
const warned = new Map<string, number>();

function warnOnce(key: string, message: string): void {
  const now = Date.now();
  const last = warned.get(key) || 0;
  if (now - last < 5 * 60_000) return;
  warned.set(key, now);
  console.error(message);
}

async function resolvePeerId(): Promise<number> {
  if (ENV_PEER_ID) return ENV_PEER_ID;

  const saved = (await dbModule()).getVkSetting('peer_id');
  if (saved && Number(saved) > 0) return Number(saved);

  // Ask VK who manages the community and write to the first manager.
  const res = (await vkApi('groups.getMembers', {
    group_id: String(GROUP_ID),
    filter: 'managers',
    count: '10',
  })) as {
    response?: { items?: (number | { id: number; role?: string })[] };
    error?: { error_msg?: string };
  };

  const first = res.response?.items?.[0];
  const manager = typeof first === 'number' ? first : first?.id;
  if (manager) {
    const mod = await dbModule();
    mod.setVkSetting('peer_id', String(manager));
    mod.setVkSetting('peer_source', 'manager');
    console.log('[vkbot] peer_id resolved from community managers:', manager);
    return manager;
  }
  return 0;
}

async function sendMessage(text: string): Promise<boolean> {
  if (!resolvedPeerId) {
    resolvedPeerId = await resolvePeerId();
    if (!resolvedPeerId) {
      warnOnce(
        'no-peer',
        '[vkbot] нет получателя: напишите боту в сообщения сообщества или задайте VK_PEER_ID',
      );
      return false;
    }
  }

  const res = await vkApi('messages.send', {
    group_id: String(GROUP_ID),
    peer_id: String(resolvedPeerId),
    message: text.slice(0, 4096),
    random_id: String(Math.floor(Math.random() * 2 ** 31)),
  });

  if (res.error) {
    const code = res.error.error_code;
    if (code === 901) {
      warnOnce(
        'permission',
        '[vkbot] получатель не разрешил сообщения от сообщества. ' +
          'Напишите сообществу любое сообщение (например /start) — бот запомнит диалог и начнёт отправлять отчёты.',
      );
    } else if (code === 902 || code === 900 || code === 100) {
      warnOnce(
        'peer',
        '[vkbot] неверный peer_id — задайте VK_PEER_ID (ваш user_id) в .env',
      );
    } else {
      console.error('[vkbot] send failed:', code, res.error.error_msg);
    }
    return false;
  }
  warned.clear();
  return true;
}

// ─── Formatting ──────────────────────────────────────────────────────────────
function formatRow(row: LogRow): string {
  const when = new Date(row.created_at).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' });
  const lines = [
    '📊 Отчёт LLM',
    `👤 ${row.email}`,
    `🕒 ${when} (МСК)`,
    `📝 ${row.doc_type} · ${row.lang}`,
    `🤖 ${row.model}`,
    `🔢 Токены: ${row.total_tokens} (prompt ${row.prompt_tokens} + completion ${row.completion_tokens})`,
    row.status === 'ok' ? '✅ Успех' : `❌ Ошибка: ${row.error_message || 'неизвестно'}`,
  ];
  if (row.pack_id) lines.push(`📦 ${row.pack_id}`);
  return lines.join('\n');
}

/** Group rows into VK messages (each ≤ 4096 chars). */
function buildBatches(rows: LogRow[]): { text: string; ids: string[] }[] {
  const batches: { text: string; ids: string[] }[] = [];
  let current: string[] = [];
  let ids: string[] = [];
  let size = 0;

  for (const row of rows) {
    const block = formatRow(row);
    if (size + block.length + 2 > MAX_MESSAGE) {
      batches.push({ text: current.join('\n\n'), ids });
      current = [];
      ids = [];
      size = 0;
    }
    current.push(block);
    ids.push(row.id);
    size += block.length + 2;
  }
  if (current.length) batches.push({ text: current.join('\n\n'), ids });
  return batches;
}

// ─── Send loop ───────────────────────────────────────────────────────────────
let sending = false;

async function flushPending(): Promise<void> {
  if (sending) return;
  sending = true;
  try {
    const rows = pendingLogs();
    if (!rows.length) return;
    const batches = buildBatches(rows);
    for (const batch of batches) {
      const ok = await sendMessage(batch.text);
      if (!ok) break; // don't mark as sent on failure; retry next tick
      markSent(batch.ids);
    }
  } catch (err) {
    console.error('[vkbot] flush error:', (err as Error).message);
  } finally {
    sending = false;
  }
}

// ─── Long Poll (for /stats and peer discovery) ───────────────────────────────
type LpState = { key: string; ts: string; server: string };

async function initLongPoll(): Promise<LpState | null> {
  const res = (await vkApi('groups.getLongPollServer', { group_id: String(GROUP_ID) })) as {
    response?: { key: string; server: string; ts: string };
    error?: { error_msg?: string };
  };
  if (!res.response) {
    console.error('[vkbot] getLongPollServer failed:', res.error?.error_msg || 'unknown');
    return null;
  }
  return res.response;
}

async function sendStats(peerId: number): Promise<void> {
  try {
    const d = db();
    const total = (d.prepare('SELECT COUNT(*) AS c FROM vk_usage_logs').get() as { c: number }).c;
    const sum = (d.prepare('SELECT COALESCE(SUM(total_tokens), 0) AS s FROM vk_usage_logs').get() as { s: number }).s;
    const byModel = d
      .prepare(
        `SELECT model, COUNT(*) AS cnt, COALESCE(SUM(total_tokens), 0) AS tokens
         FROM vk_usage_logs GROUP BY model ORDER BY cnt DESC`,
      )
      .all() as { model: string; cnt: number; tokens: number }[];

    const lines = ['📊 Статистика LLM', `Всего запросов: ${total}`, `Всего токенов: ${sum}`, ''];
    for (const r of byModel) lines.push(`• ${r.model}: ${r.cnt} запросов, ${r.tokens} токенов`);
    if (!byModel.length) lines.push('Записей пока нет.');

    const res = await vkApi('messages.send', {
      group_id: String(GROUP_ID),
      peer_id: String(peerId),
      message: lines.join('\n').slice(0, 4096),
      random_id: String(Math.floor(Math.random() * 2 ** 31)),
    });
    if (res.error) console.error('[vkbot] stats send failed:', res.error.error_code, res.error.error_msg);
  } catch (err) {
    console.error('[vkbot] stats error:', (err as Error).message);
  }
}

async function longPollLoop(): Promise<void> {
  let lp = await initLongPoll();
  if (!lp) return;

  while (true) {
    try {
      const url = new URL(lp.server);
      const res = (await vkPost(
        url.hostname,
        url.pathname,
        {
          act: 'a_check',
          key: lp.key,
          ts: lp.ts,
          wait: '25',
          mode: '2',
          v: VK_API_VERSION,
        },
        35_000,
      )) as { ts?: string; updates?: unknown[]; failed?: number };

      if (res.failed === 1 && res.ts) {
        lp.ts = res.ts;
        continue;
      }
      if (res.failed === 2 || res.failed === 3) {
        const next = await initLongPoll();
        if (next) lp = next;
        continue;
      }
      if (res.ts) lp.ts = res.ts;

      if (Array.isArray(res.updates)) {
        for (const update of res.updates) {
          if (!Array.isArray(update)) continue;
          const [type, payload] = update as [string, unknown];
          if (type !== 'message_new') continue;
          const obj = (payload as Record<string, unknown>)?.object as Record<string, unknown> | undefined;
          const msg = obj?.message as Record<string, unknown> | undefined;
          const fromId = Number(msg?.from_id) || 0;
          const peerId = Number(msg?.peer_id) || fromId;
          const text = String(msg?.text || '').trim().toLowerCase();

          // Remember who wrote to the bot: this is the safest report recipient.
          if (peerId > 0 && !ENV_PEER_ID) {
            const mod = await dbModule();
            if (mod.getVkSetting('peer_id') !== String(peerId)) {
              mod.setVkSetting('peer_id', String(peerId));
              mod.setVkSetting('peer_source', 'dialog');
              resolvedPeerId = peerId;
              console.log('[vkbot] peer_id learned from incoming message:', peerId);
            }
          }

          if (text === '/stats' || text === 'статистика') void sendStats(peerId || resolvedPeerId);
          else if (text === '/start' || text === 'начать' || text === '/help') {
            await vkApi('messages.send', {
              group_id: String(GROUP_ID),
              peer_id: String(peerId),
              message:
                'ArtPack: бот присылает отчёты о вызовах нейросети.\n\n' +
                'Команды:\n/stats — сводка по токенам\n\n' +
                'Отчёты будут приходить в этот диалог.',
              random_id: String(Math.floor(Math.random() * 2 ** 31)),
            });
          }
        }
      }
    } catch {
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

// ─── Entrypoint ──────────────────────────────────────────────────────────────
async function main() {
  if (!GROUP_ID || !GROUP_TOKEN) {
    console.log('[vkbot] not configured (VK_GROUP_ID / VK_GROUP_TOKEN missing) — exiting');
    return;
  }

  resolvedPeerId = await resolvePeerId();
  console.log(
    '[vkbot] started for group',
    GROUP_ID,
    '| peer_id:',
    resolvedPeerId || 'пока неизвестен (напишите боту)',
    '| interval',
    SEND_INTERVAL_MS,
    'ms',
  );

  await flushPending();
  setInterval(() => void flushPending(), SEND_INTERVAL_MS);
  void longPollLoop();
}

void main().catch((err) => {
  console.error('[vkbot] fatal:', err);
  process.exit(1);
});
