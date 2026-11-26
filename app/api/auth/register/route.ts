import { getDb, newId, nowIso } from '@/lib/db';
import { hashPassword } from '@/lib/crypto';
import { createSession } from '@/lib/session';
import { fail, handleError, json, readJson } from '@/lib/http';

export async function POST(req: Request) {
  try {
    const body = await readJson<{ email?: string; password?: string; consent?: boolean }>(req);
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(400, 'Введите корректный e-mail');
    if (password.length < 8) return fail(400, 'Пароль должен быть не короче 8 символов');
    if (!body.consent) return fail(400, 'Нужно согласие на обработку данных');

    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) return fail(409, 'Аккаунт с таким e-mail уже существует');

    const now = nowIso();
    const userId = newId('usr');
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, email, password_hash, consent_at, subscription_status, storage_used, locale, created_at)
         VALUES (?, ?, ?, ?, 'trial', 0, 'ru', ?)`,
      ).run(userId, email, hashPassword(password), now, now);
      db.prepare(
        `INSERT INTO profiles (user_id, fio_full, alias, bio_source, portfolio_url, phone, email, language_pref, bio_answers, updated_at)
         VALUES (?, '', '', '', '', '', ?, 'ru', '{}', ?)`,
      ).run(userId, email, now);
    });
    tx();
    createSession(userId);
    return json({ ok: true, userId });
  } catch (err) {
    return handleError(err);
  }
}
