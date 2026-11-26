import { getPack, listPackTexts, packFiles } from '@/lib/jobs';
import { fail, handleError, json, requireUser } from '@/lib/http';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const user = requireUser();
    const pack = getPack(params.id, user.id);
    if (!pack) return fail(404, 'Пакет не найден');
    return json({
      pack,
      texts: listPackTexts(pack.id),
      files: packFiles(pack.id).map((f) => ({ lang: f.lang, size: f.size, filename: f.filename })),
    });
  } catch (err) {
    return handleError(err);
  }
}
