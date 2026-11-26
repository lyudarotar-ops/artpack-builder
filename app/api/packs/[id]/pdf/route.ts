import fs from 'node:fs';
import { fail, handleError, requireUser } from '@/lib/http';
import { getPack, packFiles } from '@/lib/jobs';

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const user = requireUser();
    const pack = getPack(params.id, user.id);
    if (!pack) return fail(404, 'Пакет не найден');
    if (pack.status !== 'ready') return fail(409, 'Пакет ещё не собран');

    const url = new URL(req.url);
    const requested = url.searchParams.get('lang') || 'all';
    const files = packFiles(pack.id);
    const file = files.find((f) => f.lang === requested) ?? (files.length === 1 ? files[0] : undefined);
    if (!file || !fs.existsSync(file.path)) return fail(404, 'Файл не найден');

    const data = fs.readFileSync(file.path);
    const disposition = url.searchParams.get('download') === '1' ? 'attachment' : 'inline';
    return new Response(data, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${disposition}; filename="${file.filename}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
