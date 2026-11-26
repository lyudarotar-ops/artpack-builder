import { getDb } from '@/lib/db';
import { assertRateLimit, fail, handleError, json, requireUser } from '@/lib/http';
import { getPack, startBuild } from '@/lib/jobs';
import { isSubscribed } from '@/lib/session';

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const user = requireUser();
    const pack = getPack(params.id, user.id);
    if (!pack) return fail(404, 'Пакет не найден');
    if (!pack.facts_confirmed_at) {
      return fail(403, 'Сборка заблокирована: сначала подтвердите факты');
    }
    if (pack.status === 'running' || pack.status === 'queued') {
      return json({ ok: true, status: pack.status });
    }
    if (pack.trial_flag && pack.generated_at && !isSubscribed(user)) {
      return fail(402, 'Пробный тариф включает одну сборку. Оформите подписку, чтобы собирать пакеты без ограничений.');
    }
    assertRateLimit(`build:${user.id}`, 5, 10 * 60_000, 'Слишком много сборок подряд. Попробуйте через несколько минут.');

    getDb().prepare('UPDATE packs SET status = ?, stage = ?, progress = 0, error = NULL WHERE id = ?').run(
      'queued',
      'queued',
      pack.id,
    );
    startBuild(pack.id);
    return json({ ok: true, status: 'queued' });
  } catch (err) {
    return handleError(err);
  }
}
