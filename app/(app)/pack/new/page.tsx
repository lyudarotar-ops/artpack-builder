import { getDb } from '@/lib/db';
import { getUILang, t } from '@/lib/i18n-server';
import { requireUser } from '@/lib/http';
import { NewPackForm } from '@/components/NewPackForm';
import type { Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default function NewPackPage() {
  const user = requireUser();
  const lang = getUILang();
  const db = getDb();
  const works = (db.prepare('SELECT COUNT(*) as c FROM works WHERE user_id = ?').get(user.id) as { c: number }).c;
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id) as Profile | undefined;

  const labels: Record<string, string> = {
    title: t(lang, 'pack.title'),
    language: t(lang, 'pack.language'),
    mode: t(lang, 'pack.mode'),
    single: t(lang, 'pack.mode.single'),
    split: t(lang, 'pack.mode.split'),
    summary: t(lang, 'pack.summary'),
    pages: t(lang, 'pack.pages'),
    needProfile: t(lang, 'pack.needProfile'),
    submit: t(lang, 'pack.submit'),
    needWorks: t(lang, 'pack.needWorks'),
    works: t(lang, 'common.works'),
    error: t(lang, 'common.error'),
  };

  return (
    <div className="container container-form">
      <NewPackForm
        worksCount={works}
        profileReady={!!(profile?.fio_full && profile?.bio_source)}
        labels={labels}
      />
    </div>
  );
}
