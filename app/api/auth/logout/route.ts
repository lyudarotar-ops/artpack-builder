import { destroySession } from '@/lib/session';
import { handleError, json } from '@/lib/http';

export async function POST() {
  try {
    destroySession();
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
