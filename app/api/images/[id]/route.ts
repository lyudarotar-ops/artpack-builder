import fs from 'node:fs';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/http';
import type { ImageRow } from '@/lib/types';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = requireUser();
  const db = getDb();
  const image = db.prepare('SELECT * FROM images WHERE id = ? AND user_id = ?').get(params.id, user.id) as
    | ImageRow
    | undefined;
  if (!image || !fs.existsSync(image.path)) {
    return new Response('Not found', { status: 404 });
  }
  const data = fs.readFileSync(image.path);
  return new Response(data, {
    headers: {
      'Content-Type': image.mime,
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
