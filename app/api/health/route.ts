import { json } from '@/lib/http';

/**
 * Lightweight health check — no auth required, no DB access.
 * Returns a stable JSON envelope so external monitors can verify
 * the service is alive without triggering side-effects.
 */
export async function GET() {
  return json({
    ok: true,
    name: 'ArtPack Builder',
    version: '1.0.0',
    platform: process.env.NODE_ENV,
    uptime_seconds: process.uptime(),
    // Timestamp in UTC ISO — useful for correlating with logs
    now: new Date().toISOString(),
  });
}
