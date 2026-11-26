import fs from 'node:fs';
import { getDb } from '@/lib/db';
import { handleError, json, requireUser } from '@/lib/http';
import { destroySession } from '@/lib/session';

export async function DELETE() {
  try {
    const user = requireUser();
    const db = getDb();

    const images = db.prepare('SELECT path FROM images WHERE user_id = ?').all(user.id) as { path: string }[];
    for (const image of images) {
      try {
        fs.unlinkSync(image.path);
      } catch {
        /* ignore */
      }
    }
    const files = db
      .prepare('SELECT pf.path FROM pack_files pf JOIN packs p ON p.id = pf.pack_id WHERE p.user_id = ?')
      .all(user.id) as { path: string }[];
    for (const file of files) {
      try {
        fs.unlinkSync(file.path);
      } catch {
        /* ignore */
      }
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    destroySession();
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
