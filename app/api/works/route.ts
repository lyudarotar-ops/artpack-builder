import { getDb, newId } from '@/lib/db';
import { handleError, json, readJson, requireUser } from '@/lib/http';
import type { Work } from '@/lib/types';

const MAX_WORKS = 25;

export async function GET() {
  try {
    const user = requireUser();
    const works = getDb()
      .prepare('SELECT * FROM works WHERE user_id = ? ORDER BY sort_order, rowid')
      .all(user.id) as Work[];
    return json({ works });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = requireUser();
    const body = await readJson<Partial<Work>>(req);
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as c FROM works WHERE user_id = ?').get(user.id) as { c: number }).c;
    if (count >= MAX_WORKS) return json({ error: 'Достигнут лимит 25 работ' }, { status: 400 });

    const id = newId('wrk');
    db.prepare(
      `INSERT INTO works (id, user_id, title, year, medium, width_cm, height_cm, price, price_currency, price_on_request, collection, image_id, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      user.id,
      (body.title || '').trim() || 'Без названия',
      body.year || null,
      (body.medium || '').trim(),
      body.width_cm || null,
      body.height_cm || null,
      body.price ?? null,
      body.price_currency || 'RUB',
      body.price_on_request ? 1 : 0,
      (body.collection || '').trim(),
      body.image_id || null,
      count,
    );
    const work = db.prepare('SELECT * FROM works WHERE id = ?').get(id);
    return json({ ok: true, work });
  } catch (err) {
    return handleError(err);
  }
}
