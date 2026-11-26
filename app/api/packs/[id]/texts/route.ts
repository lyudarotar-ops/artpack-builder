import { getDb } from '@/lib/db';
import { fail, handleError, json, readJson, requireUser } from '@/lib/http';
import { listPackTexts } from '@/lib/jobs';
import type { Lang } from '@/lib/types';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const user = requireUser();
    const pack = getDb().prepare('SELECT * FROM packs WHERE id = ? AND user_id = ?').get(params.id, user.id);
    if (!pack) return fail(404, 'Пакет не найден');
    return json({ texts: listPackTexts(params.id) });
  } catch (err) {
    return handleError(err);
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const user = requireUser();
    const db = getDb();
    const pack = db.prepare('SELECT * FROM packs WHERE id = ? AND user_id = ?').get(params.id, user.id);
    if (!pack) return fail(404, 'Пакет не найден');

    const body = await readJson<{ type?: string; lang?: Lang; content?: string }>(req);
    const type = body.type || '';
    const lang = body.lang;
    if (!type || !lang || typeof body.content !== 'string') return fail(400, 'Не переданы type, lang или content');
    if (body.content.length > 20000) return fail(400, 'Слишком длинный текст');

    const result = db
      .prepare(
        `UPDATE doc_texts SET content = ?, edited_by_user = 1, needs_review = 0
         WHERE pack_id = ? AND type = ? AND lang = ?`,
      )
      .run(body.content, params.id, type, lang);
    if (result.changes === 0) return fail(404, 'Текст не найден');
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
