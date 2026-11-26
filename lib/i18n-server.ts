import { cookies } from 'next/headers';
import { UI_LOCALE_COOKIE, type UILang } from './i18n';

export { t } from './i18n';

export function getUILang(): UILang {
  const value = cookies().get(UI_LOCALE_COOKIE)?.value;
  if (value === 'en' || value === 'zh' || value === 'ru') return value;
  return 'ru';
}
