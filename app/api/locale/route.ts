import { cookies } from 'next/headers';
import { handleError, json, readJson } from '@/lib/http';
import { UI_LOCALE_COOKIE, type UILang } from '@/lib/i18n';

export async function POST(req: Request) {
  try {
    const body = await readJson<{ locale?: string }>(req);
    const locale: UILang = body.locale === 'en' || body.locale === 'zh' ? body.locale : 'ru';
    cookies().set(UI_LOCALE_COOKIE, locale, { path: '/', maxAge: 365 * 24 * 3600, sameSite: 'lax' });
    return json({ ok: true, locale });
  } catch (err) {
    return handleError(err);
  }
}
