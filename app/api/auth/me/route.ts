import { getCurrentUser, isSubscribed } from '@/lib/session';
import { handleError, json } from '@/lib/http';

export async function GET() {
  try {
    const user = getCurrentUser();
    if (!user) return json({ user: null });
    return json({ user, subscribed: isSubscribed(user) });
  } catch (err) {
    return handleError(err);
  }
}
