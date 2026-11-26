import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getUILang, t } from '@/lib/i18n-server';
import { isSubscribed } from '@/lib/session';
import { requireUser } from '@/lib/http';
import type { Pack, Profile } from '@/lib/types';
import { NavBar } from '@/components/NavBar';

export const dynamic = 'force-dynamic';

function statusChip(lang: ReturnType<typeof getUILang>, status: Pack['status']) {
  const map: Record<string, string> = {
    draft: 'chip',
    facts_pending: 'chip chip-warning',
    queued: 'chip',
    running: 'chip chip-warning',
    ready: 'chip chip-success',
    failed: 'chip chip-danger',
    blocked: 'chip chip-danger',
  };
  return <span className={map[status] || 'chip'}>{t(lang, `dash.pack.status.${status}`)}</span>;
}

export default function DashboardPage() {
  const user = requireUser();
  const lang = getUILang();
  const db = getDb();
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id) as Profile | undefined;
  const worksCount = (db.prepare('SELECT COUNT(*) as c FROM works WHERE user_id = ?').get(user.id) as { c: number }).c;
  const pack = db
    .prepare('SELECT * FROM packs WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(user.id) as Pack | undefined;

  const profileReady = !!(profile?.fio_full && profile?.bio_source);
  const subscribed = isSubscribed(user);
  const storageMb = Math.round((user.storage_used / (1024 * 1024)) * 10) / 10;

  return (
    <div className="container container-wide">
      <div className="row-between" style={{ marginBottom: 32 }}>
        <div>
          <p className="overline">ArtPack Builder</p>
          <h1 style={{ marginTop: 8 }}>{t(lang, 'dash.title')}</h1>
        </div>
        <div className="row">
          <span className={subscribed ? 'chip chip-success' : 'chip chip-warning'}>
            {subscribed ? t(lang, 'dash.sub.active') : t(lang, 'dash.sub.trial')}
          </span>
          {!subscribed && (
            <Link href="/billing" className="btn btn-outline btn-sm">
              {t(lang, 'billing.subscribe')}
            </Link>
          )}
        </div>
      </div>

      <div className="grid-3" style={{ marginBottom: 32 }}>
        <div className="card">
          <p className="overline">{t(lang, 'dash.profile.status')}</p>
          <p style={{ fontFamily: 'var(--font-serif)', fontSize: 26, marginTop: 8 }}>
            {profileReady ? t(lang, 'dash.profile.ready') : t(lang, 'dash.profile.empty')}
          </p>
          <Link href="/profile" className="btn btn-outline btn-sm" style={{ marginTop: 16 }}>
            {t(lang, 'dash.fill.profile')}
          </Link>
        </div>
        <div className="card">
          <p className="overline">{t(lang, 'dash.works.count')}</p>
          <p style={{ fontFamily: 'var(--font-serif)', fontSize: 26, marginTop: 8 }} className="tabular">
            {worksCount}
          </p>
          <Link href="/works" className="btn btn-outline btn-sm" style={{ marginTop: 16 }}>
            {t(lang, 'nav.works')}
          </Link>
        </div>
        <div className="card">
          <p className="overline">{t(lang, 'dash.storage')}</p>
          <p style={{ fontFamily: 'var(--font-serif)', fontSize: 26, marginTop: 8 }} className="tabular">
            {storageMb} / 100 MB
          </p>
          <div className="progress-track" style={{ marginTop: 16 }}>
            <div className="progress-fill" style={{ width: `${Math.min(100, storageMb)}%` }} />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="row-between">
          <h2>{t(lang, 'dash.pack.title')}</h2>
          {pack ? statusChip(lang, pack.status) : null}
        </div>
        {pack ? (
          <div className="stack stack-4" style={{ marginTop: 16 }}>
            <p className="small muted">
              {new Date(pack.created_at).toLocaleDateString()} · {JSON.parse(pack.languages).join(' / ')} ·{' '}
              {pack.pdf_mode === 'single' ? t(lang, 'pack.mode.single') : t(lang, 'pack.mode.split')}
            </p>
            <div className="row row-wrap">
              {pack.status === 'facts_pending' && (
                <Link href={`/pack/${pack.id}/facts`} className="btn btn-primary">
                  {t(lang, 'facts.title')}
                </Link>
              )}
              {(pack.status === 'draft' || pack.status === 'queued') && (
                <Link href={`/pack/${pack.id}/editor`} className="btn btn-primary">
                  {t(lang, 'editor.title')}
                </Link>
              )}
              {(pack.status === 'running' || pack.status === 'queued') && (
                <Link href={`/pack/${pack.id}/build`} className="btn btn-primary">
                  {t(lang, 'dash.pack.continue')}
                </Link>
              )}
              {pack.status === 'ready' && (
                <Link href={`/pack/${pack.id}/result`} className="btn btn-primary">
                  {t(lang, 'build.open')}
                </Link>
              )}
              {(pack.status === 'failed' || pack.status === 'blocked') && (
                <Link href={`/pack/${pack.id}/build`} className="btn btn-primary">
                  {t(lang, 'build.retry')}
                </Link>
              )}
              <Link href="/pack/new" className="btn btn-outline">
                {t(lang, 'dash.pack.new')}
              </Link>
            </div>
          </div>
        ) : (
          <div className="empty" style={{ marginTop: 16 }}>
            <p style={{ fontFamily: 'var(--font-serif)', fontSize: 22 }}>{t(lang, 'dash.pack.none')}</p>
            <p className="small muted" style={{ marginTop: 8 }}>
              {worksCount === 0 ? t(lang, 'works.empty.text') : t(lang, 'pack.summary')}
            </p>
            <div className="row" style={{ justifyContent: 'center', marginTop: 24 }}>
              {!profileReady && (
                <Link href="/profile" className="btn btn-outline">
                  {t(lang, 'dash.fill.profile')}
                </Link>
              )}
              {worksCount === 0 && (
                <Link href="/works" className="btn btn-outline">
                  {t(lang, 'works.add')}
                </Link>
              )}
              {profileReady && worksCount > 0 && (
                <Link href="/pack/new" className="btn btn-accent">
                  {t(lang, 'dash.pack.new')}
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
