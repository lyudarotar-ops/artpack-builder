import { NextResponse } from 'next/server';
import { getCurrentUser, type SessionUser } from './session';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(status: number, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function requireUser(): SessionUser {
  const user = getCurrentUser();
  if (!user) throw new HttpError(401, 'Требуется вход в аккаунт');
  return user;
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, 'Некорректный JSON в запросе');
  }
}

export function handleError(err: unknown) {
  if (err instanceof HttpError) return fail(err.status, err.message);
  const message = err instanceof Error ? err.message : 'Неизвестная ошибка';
  // eslint-disable-next-line no-console
  console.error('[api]', err);
  return fail(500, message);
}

/** Simple in-memory rate limiter (per process, sufficient for the MVP demo). */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

export function assertRateLimit(key: string, limit: number, windowMs: number, message: string) {
  if (!rateLimit(key, limit, windowMs)) {
    throw new HttpError(429, message);
  }
}
