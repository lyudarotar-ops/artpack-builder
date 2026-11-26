import { cookies } from 'next/headers';
import { getDb, newId, nowIso } from './db';

export const SESSION_COOKIE = 'artpack_session';
const SESSION_DAYS = 14;

export type SessionUser = {
  id: string;
  email: string;
  subscription_status: 'trial' | 'active' | 'cancelled' | 'expired';
  subscription_until: string | null;
  storage_used: number;
  locale: string;
  created_at: string;
};

export function createSession(userId: string): string {
  const db = getDb();
  const id = newId('ses');
  const created = new Date();
  const expires = new Date(created.getTime() + SESSION_DAYS * 24 * 3600 * 1000);
  db.prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    id,
    userId,
    created.toISOString(),
    expires.toISOString(),
  );
  cookies().set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 3600,
  });
  return id;
}

export function destroySession() {
  const jar = cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (id) {
    getDb().prepare('DELETE FROM sessions WHERE id = ?').run(id);
  }
  jar.delete(SESSION_COOKIE);
}

export function getCurrentUser(): SessionUser | null {
  const id = cookies().get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.subscription_status, u.subscription_until, u.storage_used, u.locale, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > ?`,
    )
    .get(id, nowIso()) as SessionUser | undefined;
  return row ?? null;
}

export function isSubscribed(user: SessionUser): boolean {
  if (user.subscription_status === 'active') return true;
  if (user.subscription_status === 'cancelled' && user.subscription_until) {
    return new Date(user.subscription_until).getTime() > Date.now();
  }
  return false;
}
