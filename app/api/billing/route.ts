import fs from 'node:fs';
import { getDb, nowIso } from '@/lib/db';
import { fail, handleError, json, requireUser } from '@/lib/http';
import { isSubscribed } from '@/lib/session';

export async function POST() {
  try {
    const user = requireUser();
    const db = getDb();
    const until = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    db.prepare("UPDATE users SET subscription_status = 'active', subscription_until = ? WHERE id = ?").run(until, user.id);
    db.prepare('INSERT INTO billing_events (id, user_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)').run(
      `be_${Math.random().toString(36).slice(2, 12)}`,
      user.id,
      'checkout.demo',
      JSON.stringify({ amount: 990, currency: 'RUB', until }),
      nowIso(),
    );
    return json({ ok: true, status: 'active', until });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE() {
  try {
    const user = requireUser();
    const db = getDb();
    const row = db.prepare('SELECT subscription_until FROM users WHERE id = ?').get(user.id) as
      | { subscription_until: string | null }
      | undefined;
    const until = row?.subscription_until || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    db.prepare("UPDATE users SET subscription_status = 'cancelled', subscription_until = ? WHERE id = ?").run(until, user.id);
    db.prepare('INSERT INTO billing_events (id, user_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)').run(
      `be_${Math.random().toString(36).slice(2, 12)}`,
      user.id,
      'cancel.demo',
      JSON.stringify({ until }),
      nowIso(),
    );
    return json({ ok: true, status: 'cancelled', until });
  } catch (err) {
    return handleError(err);
  }
}

export async function GET() {
  try {
    const user = requireUser();
    return json({ subscribed: isSubscribed(user), status: user.subscription_status, until: user.subscription_until });
  } catch (err) {
    return handleError(err);
  }
}

/** Placeholder for Tilda form webhooks (demo only). */
export async function PUT(req: Request) {
  try {
    const secret = process.env.TILDA_WEBHOOK_SECRET;
    const provided = req.headers.get('x-tilda-secret');
    if (secret && provided !== secret) return fail(401, 'Неверная подпись вебхука');
    const body = (await req.json()) as { email?: string; event?: string };
    if (!body.email) return fail(400, 'Не передан email');
    const db = getDb();
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(body.email.toLowerCase()) as
      | { id: string }
      | undefined;
    if (!user) return json({ ok: true, ignored: true });
    const until = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    db.prepare("UPDATE users SET subscription_status = 'active', subscription_until = ? WHERE id = ?").run(until, user.id);
    db.prepare('INSERT INTO billing_events (id, user_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)').run(
      `be_${Math.random().toString(36).slice(2, 12)}`,
      user.id,
      `tilda.${body.event || 'payment'}`,
      JSON.stringify(body),
      nowIso(),
    );
    void fs;
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
