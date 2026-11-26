import fs from 'node:fs';
import path from 'node:path';
import { getDb, newId, nowIso, dataDir } from './db';
import { readJpegSize, isLowResolution } from './jpeg';
import type { ImageRow } from './types';

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per file (TZ F2)
export const MAX_ACCOUNT_BYTES = 100 * 1024 * 1024; // 100 MB per account

export type UploadResult =
  | { ok: true; image: ImageRow; warning?: 'low_resolution' }
  | { ok: false; code: 'not_jpeg' | 'too_large' | 'storage_limit' | 'no_file'; message: string };

export async function saveImageUpload(userId: string, file: File): Promise<UploadResult> {
  if (!file || typeof file.arrayBuffer !== 'function' || file.size === 0) {
    return { ok: false, code: 'no_file', message: 'Файл не выбран' };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, code: 'too_large', message: 'Файл больше 10 МБ' };
  }
  const db = getDb();
  const user = db.prepare('SELECT storage_used FROM users WHERE id = ?').get(userId) as
    | { storage_used: number }
    | undefined;
  if (!user) return { ok: false, code: 'no_file', message: 'Пользователь не найден' };
  if (user.storage_used + file.size > MAX_ACCOUNT_BYTES) {
    return { ok: false, code: 'storage_limit', message: 'Лимит хранилища 100 МБ на аккаунт исчерпан' };
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const size = readJpegSize(buf);
  if (!size) {
    return { ok: false, code: 'not_jpeg', message: 'Файл не JPEG' };
  }

  const id = newId('img');
  const filename = `${id}.jpg`;
  const dir = dataDir('uploads');
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, filename);
  fs.writeFileSync(filePath, buf);

  db.prepare(
    `INSERT INTO images (id, user_id, filename, mime, width, height, size, path, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, userId, filename, 'image/jpeg', size.width, size.height, file.size, filePath, nowIso());
  db.prepare('UPDATE users SET storage_used = storage_used + ? WHERE id = ?').run(file.size, userId);

  const image = db.prepare('SELECT * FROM images WHERE id = ?').get(id) as ImageRow;
  return {
    ok: true,
    image,
    warning: isLowResolution(size.width, size.height) ? 'low_resolution' : undefined,
  };
}

export function deleteImage(imageId: string) {
  const db = getDb();
  const image = db.prepare('SELECT * FROM images WHERE id = ?').get(imageId) as ImageRow | undefined;
  if (!image) return;
  try {
    fs.unlinkSync(image.path);
  } catch {
    // file may already be gone
  }
  db.prepare('UPDATE users SET storage_used = MAX(0, storage_used - ?) WHERE id = ?').run(image.size, image.user_id);
  db.prepare('DELETE FROM images WHERE id = ?').run(imageId);
}
