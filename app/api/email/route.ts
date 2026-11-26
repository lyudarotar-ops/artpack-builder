import { getDb, newId, nowIso } from '@/lib/db';
import { fail, handleError, json, readJson, requireUser } from '@/lib/http';
import { getPack } from '@/lib/jobs';

export async function POST(req: Request) {
  try {
    const user = requireUser();
    const body = await readJson<{ packId?: string; email?: string }>(req);
    const pack = body.packId ? getPack(body.packId, user.id) : null;
    if (!pack) return fail(404, 'Пакет не найден');
    if (pack.status !== 'ready') return fail(409, 'Пакет ещё не собран');

    const email = (body.email || user.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(400, 'Некорректный e-mail');

    const token = newId('dl') + newId('x');
    const now = new Date();
    const expires = new Date(now.getTime() + 72 * 3600 * 1000);
    getDb()
      .prepare(
        'INSERT INTO email_log (id, pack_id, user_id, email, token, sent_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(newId('em'), pack.id, user.id, email, token, now.toISOString(), expires.toISOString());

    // Demo SMTP: no real message is sent, the link is returned to the UI.
    return json({
      ok: true,
      mock: !process.env.SMTP_URL,
      link: `/download/${token}`,
      expiresAt: expires.toISOString(),
    });
  } catch (err) {
    return handleError(err);
  }
}
