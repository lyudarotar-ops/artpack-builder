import { getDb } from '@/lib/db';
import { deleteImage } from '@/lib/storage';
import { fail, handleError, json, readJson, requireUser } from '@/lib/http';
import type { Work } from '@/lib/types';

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const user = requireUser();
    const db = getDb();
    const existing = db.prepare('SELECT * FROM works WHERE id = ? AND user_id = ?').get(params.id, user.id) as
      | Work
      | undefined;
    if (!existing) return fail(404, 'Работа не найдена');

    const body = await readJson<Partial<Work>>(req);
    db.prepare(
      `UPDATE works SET title = ?, year = ?, medium = ?, width_cm = ?, height_cm = ?, price = ?,
        price_currency = ?, price_on_request = ?, collection = ?, image_id = ?, sort_order = ? WHERE id = ?`,
    ).run(
      (body.title ?? existing.title).trim(),
      body.year ?? existing.year,
      (body.medium ?? existing.medium).trim(),
      body.width_cm ?? existing.width_cm,
      body.height_cm ?? existing.height_cm,
      body.price === undefined ? existing.price : body.price,
      body.price_currency ?? existing.price_currency,
      body.price_on_request === undefined ? existing.price_on_request : body.price_on_request ? 1 : 0,
      (body.collection ?? existing.collection).trim(),
      body.image_id === undefined ? existing.image_id : body.image_id,
      body.sort_order ?? existing.sort_order,
      params.id,
    );
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const user = requireUser();
    const db = getDb();
    const existing = db.prepare('SELECT * FROM works WHERE id = ? AND user_id = ?').get(params.id, user.id) as
      | Work
      | undefined;
    if (!existing) return fail(404, 'Работа не найдена');
    db.prepare('DELETE FROM works WHERE id = ?').run(params.id);
    if (existing.image_id) deleteImage(existing.image_id);
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
