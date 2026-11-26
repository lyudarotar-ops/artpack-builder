import { getDb, newId, nowIso } from '@/lib/db';
import { createFactLocks, loadFactContext } from '@/lib/facts';
import { fail, handleError, json, readJson, requireUser } from '@/lib/http';
import { isSubscribed } from '@/lib/session';
import type { Lang, Pack } from '@/lib/types';

export async function GET() {
  try {
    const user = requireUser();
    const packs = getDb()
      .prepare('SELECT * FROM packs WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id) as Pack[];
    return json({ packs });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = requireUser();
    const body = await readJson<{ languages?: string[]; pdfMode?: string }>(req);
    const languages = (body.languages || ['ru']).filter((l): l is Lang => l === 'ru' || l === 'en' || l === 'zh');
    if (!languages.length) return fail(400, 'Выберите хотя бы один язык');
    const pdfMode = body.pdfMode === 'split' ? 'split' : 'single';

    const ctx = loadFactContext(user.id);
    if (!ctx) return fail(400, 'Сначала заполните профиль');
    if (!ctx.works.length) return fail(400, 'Добавьте хотя бы одну работу');
    if (!(ctx.profile.fio_full || ctx.profile.alias)) return fail(400, 'Укажите имя или псевдоним в профиле');

    const db = getDb();
    const id = newId('pack');
    const trial = isSubscribed(user) ? 0 : 1;
    db.prepare(
      `INSERT INTO packs (id, user_id, languages, pdf_mode, status, stage, progress, trial_flag, created_at)
       VALUES (?, ?, ?, ?, 'facts_pending', 'facts', 0, ?, ?)`,
    ).run(id, user.id, JSON.stringify(languages), pdfMode, trial, nowIso());
    createFactLocks(id, ctx);
    return json({ ok: true, id });
  } catch (err) {
    return handleError(err);
  }
}
