import fs from 'node:fs';
import { getDb, nowIso } from '@/lib/db';
import { fail, handleError } from '@/lib/http';

export async function GET(_req: Request, { params }: { params: { token: string } }) {
  try {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM email_log WHERE token = ?')
      .get(params.token) as { pack_id: string; expires_at: string } | undefined;
    if (!row) return fail(404, 'Ссылка не найдена');
    if (new Date(row.expires_at).getTime() < Date.now()) return fail(410, 'Срок ссылки истёк');

    const files = db.prepare('SELECT * FROM pack_files WHERE pack_id = ?').all(row.pack_id) as
      | { path: string; filename: string; lang: string }[];
    const file = files.find((f) => f.lang === 'all') ?? files[0];
    if (!file || !fs.existsSync(file.path)) return fail(404, 'Файл не найден');
    void nowIso;
    const data = fs.readFileSync(file.path);
    return new Response(data, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${file.filename}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
