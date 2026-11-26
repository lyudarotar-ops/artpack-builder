import { getDb, nowIso } from './db';

/**
 * Write an LLM usage record to the local SQLite database.
 *
 * Called from lib/llm.ts after each model call.
 * The VK bot (scripts/vk-bot.ts) reads un-sent records and sends them.
 *
 * Safe to call when VK is not configured — only DB write happens.
 */
export function logLlmUsage(params: {
  userId: string;
  email: string;
  packId?: string;
  docType: string;
  lang: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  status: 'ok' | 'error';
  errorMessage?: string;
}): void {
  try {
    getDb()
      .prepare(
        `INSERT INTO vk_usage_logs
           (id, user_id, email, pack_id, doc_type, lang, model,
            prompt_tokens, completion_tokens, total_tokens, status, error_message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        `vkl_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
        params.userId,
        params.email,
        params.packId || null,
        params.docType,
        params.lang,
        params.model,
        params.promptTokens,
        params.completionTokens,
        params.totalTokens,
        params.status,
        params.errorMessage || null,
        nowIso(),
      );
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[vk-log] db write failed:', (err as Error).message);
  }
}

/** Read a runtime setting written by the bot (e.g. the resolved VK peer_id). */
export function getVkSetting(key: string): string | null {
  try {
    const row = getDb().prepare('SELECT value FROM vk_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value ?? null;
  } catch {
    return null;
  }
}

/** Persist a runtime setting (e.g. the peer_id of the person who wrote to the bot). */
export function setVkSetting(key: string, value: string): void {
  try {
    getDb()
      .prepare(
        `INSERT INTO vk_settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(key, value, nowIso());
  } catch {
    /* ignore */
  }
}
