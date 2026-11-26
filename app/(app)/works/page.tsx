import { getDb } from '@/lib/db';
import { getUILang, t } from '@/lib/i18n-server';
import { requireUser } from '@/lib/http';
import { WorksEditor } from '@/components/WorksEditor';
import type { Work } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default function WorksPage() {
  const user = requireUser();
  const lang = getUILang();
  const works = getDb()
    .prepare('SELECT * FROM works WHERE user_id = ? ORDER BY sort_order, rowid')
    .all(user.id) as Work[];

  const labels: Record<string, string> = {
    title: t(lang, 'works.title'),
    add: t(lang, 'works.add'),
    limit: t(lang, 'works.limit'),
    of: t(lang, 'common.of'),
    empty: t(lang, 'works.empty'),
    emptyText: t(lang, 'works.empty.text'),
    image: t(lang, 'works.field.image'),
    name: t(lang, 'profile.name'),
    year: t(lang, 'works.field.year'),
    medium: t(lang, 'works.field.medium'),
    size: t(lang, 'works.field.size'),
    price: t(lang, 'works.field.price'),
    collection: t(lang, 'works.field.collection'),
    titleField: t(lang, 'works.field.title'),
    onRequest: t(lang, 'works.onRequest'),
    uploadLowres: t(lang, 'works.upload.lowres'),
    uploadNotJpeg: t(lang, 'works.upload.notjpeg'),
    uploadLimit: t(lang, 'works.upload.limit'),
    missing: t(lang, 'works.missing'),
    replace: t(lang, 'common.edit'),
    delete: t(lang, 'common.delete'),
    deleteConfirm: `${t(lang, 'common.delete')}?`,
    error: t(lang, 'common.error'),
    toPack: t(lang, 'pack.submit'),
  };

  return (
    <div className="container container-wide">
      <WorksEditor initial={works} labels={labels} />
    </div>
  );
}
