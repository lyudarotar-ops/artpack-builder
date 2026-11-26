import { getDb, nowIso } from '@/lib/db';
import { loadFactContext } from '@/lib/facts';
import { fail, handleError, json, requireUser } from '@/lib/http';
import { getPack, startGeneration } from '@/lib/jobs';

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const user = requireUser();
    const pack = getPack(params.id, user.id);
    if (!pack) return fail(404, 'Пакет не найден');
    const ctx = loadFactContext(user.id);
    if (!ctx) return fail(400, 'Профиль не найден');
    if (!ctx.works.length) return fail(400, 'Добавьте работы перед подтверждением фактов');
    if (!(ctx.profile.fio_full || ctx.profile.alias)) return fail(400, 'Укажите имя или псевдоним');

    const now = nowIso();
    const db = getDb();
    db.prepare('UPDATE packs SET facts_confirmed_at = ?, status = ?, stage = ?, error = NULL WHERE id = ?').run(
      now,
      'queued',
      'texts',
      pack.id,
    );
    db.prepare('UPDATE fact_locks SET confirmed_at = ? WHERE pack_id = ?').run(now, pack.id);
    startGeneration(pack.id);
    return json({ ok: true, confirmedAt: now });
  } catch (err) {
    return handleError(err);
  }
}
