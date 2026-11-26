import { getDb } from '@/lib/db';
import { verifyPassword } from '@/lib/crypto';
import { createSession } from '@/lib/session';
import { assertRateLimit, fail, handleError, json, readJson } from '@/lib/http';

export async function POST(req: Request) {
  try {
    const body = await readJson<{ email?: string; password?: string }>(req);
    const email = (body.email || '').trim().toLowerCase();
    assertRateLimit(`login:${email}`, 10, 60_000, 'Слишком много попыток входа. Попробуйте через минуту.');

    const db = getDb();
    const user = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email) as
      | { id: string; password_hash: string }
      | undefined;
    if (!user || !verifyPassword(body.password || '', user.password_hash)) {
      return fail(401, 'Неверный e-mail или пароль');
    }
    createSession(user.id);
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
