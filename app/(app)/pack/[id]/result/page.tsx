import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getUILang, t } from '@/lib/i18n-server';
import { getPack, packFiles } from '@/lib/jobs';
import { isSubscribed } from '@/lib/session';
import { requireUser } from '@/lib/http';
import { ResultActions } from '@/components/ResultActions';
import type { Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default function ResultPage({ params }: { params: { id: string } }) {
  const user = requireUser();
  const lang = getUILang();
  const pack = getPack(params.id, user.id);
  if (!pack) notFound();
  if (pack.status !== 'ready') redirect(`/pack/${pack.id}/build`);

  const files = packFiles(pack.id);
  const profile = getDb().prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id) as Profile | undefined;
  const subscribed = isSubscribed(user);

  const labels: Record<string, string> = {
    title: t(lang, 'result.title'),
    download: t(lang, 'result.download'),
    email: t(lang, 'result.email'),
    emailSent: t(lang, 'result.email.sent'),
    emailMock: t(lang, 'result.email.mock'),
    otherLang: t(lang, 'result.otherLang'),
    watermark: t(lang, 'result.watermark'),
    subscribe: t(lang, 'result.subscribe'),
    error: t(lang, 'common.error'),
  };

  return (
    <div className="container container-wide stack stack-6">
      <div className="row-between">
        <div>
          <p className="overline">S10 · {labels.title}</p>
          <h1 style={{ marginTop: 8 }}>{labels.title}</h1>
          <p className="caption" style={{ marginTop: 6 }}>
            {new Date(pack.generated_at || pack.created_at).toLocaleString()}
          </p>
        </div>
        <div className="row">
          {!subscribed && <span className="chip chip-warning">{labels.watermark}</span>}
          <Link href="/dashboard" className="btn btn-outline btn-sm">
            {t(lang, 'nav.dashboard')}
          </Link>
        </div>
      </div>

      {!subscribed && (
        <div className="alert alert-info">
          <div className="row-between" style={{ width: '100%' }}>
            <span>{labels.watermark}</span>
            <Link href="/billing" className="btn btn-accent btn-sm">
              {labels.subscribe}
            </Link>
          </div>
        </div>
      )}

      <div className="grid-2" style={{ gridTemplateColumns: '2fr 1fr', alignItems: 'start' }}>
        <div className="card-flat">
          <iframe
            className="pdf-frame"
            src={`/api/packs/${pack.id}/pdf`}
            title={labels.title}
            style={{ border: 'none', borderRadius: '8px' }}
          />
        </div>
        <div className="stack stack-4">
          <div className="card stack stack-3">
            <h3>{labels.download}</h3>
            {files.map((file) => (
              <a
                key={file.lang}
                className="btn btn-primary btn-block"
                href={`/api/packs/${pack.id}/pdf?lang=${file.lang}&download=1`}
              >
                {file.lang === 'all' ? labels.download : `${labels.download} · ${file.lang.toUpperCase()}`}
              </a>
            ))}
            <p className="caption">
              {files.reduce((sum, f) => sum + f.size, 0) > 0
                ? `${Math.round(files.reduce((sum, f) => sum + f.size, 0) / 1024)} KB`
                : ''}
            </p>
          </div>

          <div className="card stack stack-3">
            <h3>{labels.email}</h3>
            <ResultActions packId={pack.id} defaultEmail={profile?.email || user.email} labels={labels} />
          </div>

          <Link href="/pack/new" className="btn btn-outline btn-block">
            {labels.otherLang}
          </Link>
        </div>
      </div>
    </div>
  );
}
