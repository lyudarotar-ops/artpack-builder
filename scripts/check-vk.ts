/**
 * Diagnostic script for the VK bot connection.
 *
 * Loads `.env` from the project root, then:
 *   1. validates the community token via groups.getById;
 *   2. requests a Long Poll server (groups.getLongPollServer);
 *   3. optionally sends a test message (--send).
 *
 * The token is never printed: only the outcome and error codes.
 */
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';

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

function vkPost(method: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const body = Buffer.from(new URLSearchParams(params).toString());
    const req = https.request(
      {
        hostname: 'api.vk.com',
        port: 443,
        path: `/method/${method}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': body.length,
        },
        timeout: 30_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>);
          } catch {
            reject(new Error('invalid JSON from VK'));
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  loadEnv();
  const groupId = (process.env.VK_GROUP_ID || '').trim();
  const token = (process.env.VK_GROUP_TOKEN || '').trim();
  const peerId = (process.env.VK_PEER_ID || '').trim();

  console.log('config: {');
  console.log('  groupId:', groupId ? `${groupId} (${groupId.length} цифр)` : 'не задан');
  console.log('  token:', token ? `задан (${token.length} символов)` : 'не задан');
  console.log('  peerId:', peerId || `не задан → по умолчанию ${groupId}`);
  console.log('}');

  if (!groupId || !token) {
    console.log('VK не настроен: заполните VK_GROUP_ID и VK_GROUP_TOKEN в .env');
    return;
  }
  if (!/^-?\d+$/.test(groupId)) {
    console.log('ОШИБКА: VK_GROUP_ID должен быть числом (без минуса). Сейчас:', groupId);
    return;
  }

  const base = { access_token: token, v: '5.131', group_id: groupId };

  const info = (await vkPost('groups.getById', { ...base })) as {
    response?: unknown;
    error?: { error_code: number; error_msg: string };
  };
  if (info.error) {
    console.log(`groups.getById: ОШИБКА ${info.error.error_code} — ${info.error.error_msg}`);
    if (info.error.error_code === 5) console.log('  → токен недействителен или истёк');
    if (info.error.error_code === 27) console.log('  → ключ выдан не для этого сообщества');
    return;
  }
  console.log('groups.getById: OK — токен действителен, доступ к сообществу есть');

  const lp = (await vkPost('groups.getLongPollServer', base)) as {
    response?: { server: string; key: string; ts: string };
    error?: { error_code: number; error_msg: string };
  };
  if (lp.error) {
    console.log(`groups.getLongPollServer: ОШИБКА ${lp.error.error_code} — ${lp.error.error_msg}`);
    if (lp.error.error_code === 27) {
      console.log('  → в ключе нет права «Управление сообществом»');
    }
    return;
  }
  console.log('groups.getLongPollServer: OK — Long Poll доступен');
  console.log('  сервер:', lp.response?.server);

  // Who manages the community — the bot writes reports to the first manager.
  const members = (await vkPost('groups.getMembers', {
    ...base,
    filter: 'managers',
    count: '10',
  })) as { response?: { items?: (number | { id: number; role?: string })[] } };
  const managers = (members.response?.items || []).map((m) => (typeof m === 'number' ? m : m.id));
  console.log('администраторы сообщества:', managers.length ? managers.join(', ') : 'не найдены');

  // Existing dialogs of the community.
  const conv = (await vkPost('messages.getConversations', {
    ...base,
    count: '20',
  })) as { response?: { count?: number; items?: unknown[] }; error?: { error_msg?: string } };
  const convCount = conv.response?.count ?? 0;
  console.log('диалогов у сообщества:', convCount);

  if (process.argv.includes('--send')) {
    const target = peerId || String(managers[0] || '');
    if (!target) {
      console.log('messages.send: некому отправлять — нет администраторов и VK_PEER_ID');
      return;
    }
    const sent = (await vkPost('messages.send', {
      ...base,
      peer_id: target,
      message: '✅ ArtPack: тестовое сообщение от VK-бота. Отчёты о токенах будут приходить сюда.',
      random_id: String(Date.now() % 2_000_000_000),
    })) as { response?: unknown; error?: { error_code: number; error_msg: string } };

    if (sent.error) {
      console.log(`messages.send (peer_id=${target}): ОШИБКА ${sent.error.error_code} — ${sent.error.error_msg}`);
      if (sent.error.error_code === 901) {
        console.log('  → получатель не разрешил сообщения от сообщества.');
        console.log('    Решение: откройте сообщество в ВК и нажмите «Написать сообщение» (или отправьте /start),');
        console.log('    затем повторите проверку. После этого бот запомнит диалог автоматически.');
      }
      if (sent.error.error_code === 902 || sent.error.error_code === 900) {
        console.log('  → нельзя писать этому получателю; укажите VK_PEER_ID (ваш user_id) в .env');
      }
      if (sent.error.error_code === 100) {
        console.log('  → неверный peer_id; укажите VK_PEER_ID (ваш user_id) в .env');
      }
      if (sent.error.error_code === 7) {
        console.log('  → в ключе нет права «Сообщения сообщества»');
      }
    } else {
      console.log(`messages.send (peer_id=${target}): OK — сообщение отправлено`);
    }
  } else if (convCount === 0) {
    console.log('');
    console.log('СОВЕТ: у сообщества ещё нет диалогов. Напишите сообществу первое сообщение');
    console.log('(«Написать сообщение» на странице сообщества) — иначе VK не даст боту писать первым.');
  }
}

void main().catch((err) => console.log('error:', (err as Error).message));
