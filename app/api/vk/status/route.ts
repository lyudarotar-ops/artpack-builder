import { getDb } from '@/lib/db';
import { json, requireUser } from '@/lib/http';
import { getVkSetting } from '@/lib/vk-log';

/**
 * Diagnostic endpoint: VK bot configuration and usage statistics.
 * Never returns the group token or any secret.
 */
export async function GET() {
  try {
    requireUser();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Требуется вход в аккаунт';
    return json({ error: message }, { status: 401 });
  }

  const configured = Boolean(
    process.env.VK_GROUP_ID && process.env.VK_GROUP_TOKEN && process.env.VK_GROUP_TOKEN.trim(),
  );
  const peerFromEnv = process.env.VK_PEER_ID || null;
  const peerFromDb = getVkSetting('peer_id');
  const peerSource = peerFromEnv ? 'env' : peerFromDb ? getVkSetting('peer_source') || 'manager' : 'none';

  let stats: { total: number; sent: number; pending: number; tokens: number } | null = null;
  let lastError: string | null = null;
  try {
    const db = getDb();
    const total = (db.prepare('SELECT COUNT(*) AS c FROM vk_usage_logs').get() as { c: number }).c;
    const sent = (db.prepare('SELECT COUNT(*) AS c FROM vk_usage_logs WHERE sent_at IS NOT NULL').get() as {
      c: number;
    }).c;
    const tokens = (
      db.prepare('SELECT COALESCE(SUM(total_tokens), 0) AS s FROM vk_usage_logs').get() as { s: number }
    ).s;
    stats = { total, sent, pending: total - sent, tokens };
    const errRow = db
      .prepare('SELECT error_message FROM vk_usage_logs WHERE status = ? ORDER BY created_at DESC LIMIT 1')
      .get('error') as { error_message: string | null } | undefined;
    lastError = errRow?.error_message ?? null;
  } catch {
    stats = null;
  }

  return json({
    configured,
    groupId: configured ? process.env.VK_GROUP_ID : null,
    peerId: peerFromEnv || peerFromDb || null,
    peerSource,
    sendInterval: Number(process.env.VK_SEND_INTERVAL) || 30_000,
    hint:
      configured && !peerFromEnv && !peerFromDb
        ? 'Напишите сообществу любое сообщение (например /start), чтобы бот узнал, куда отправлять отчёты.'
        : null,
    lastError,
    stats,
  });
}
