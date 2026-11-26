import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getUILang, t } from '@/lib/i18n-server';
import { NavBar } from '@/components/NavBar';

export const dynamic = 'force-dynamic';

export default async function DownloadPage({ params }: { params: { token: string } }) {
  const lang = getUILang();
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM email_log WHERE token = ?')
    .get(params.token) as { expires_at: string; pack_id: string } | undefined;

  const expired = !row || new Date(row.expires_at).getTime() < Date.now();

  return (
    <>
      <NavBar />
      <main className="page">
        <div className="container container-form">
          <div className="card stack stack-4">
            <p className="overline">{t(lang, 'download.title')}</p>
            <h1>{expired ? t(lang, 'download.expired') : t(lang, 'download.ready')}</h1>
            {expired ? (
              <>
                <p className="lead">{t(lang, 'download.expired.text')}</p>
                <Link href="/dashboard" className="btn btn-primary">
                  {t(lang, 'nav.dashboard')}
                </Link>
              </>
            ) : (
              <a className="btn btn-accent" href={`/api/download/${params.token}`}>
                {t(lang, 'result.download')}
              </a>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
