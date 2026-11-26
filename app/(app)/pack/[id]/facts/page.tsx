import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { collectFactItems, loadFactContext, listFactLocks } from '@/lib/facts';
import { getUILang, t } from '@/lib/i18n-server';
import { getPack } from '@/lib/jobs';
import { requireUser } from '@/lib/http';
import { FactsConfirm } from '@/components/FactsConfirm';

export const dynamic = 'force-dynamic';

export default function FactsPage({ params }: { params: { id: string } }) {
  const user = requireUser();
  const lang = getUILang();
  const pack = getPack(params.id, user.id);
  if (!pack) notFound();
  const ctx = loadFactContext(user.id);
  if (!ctx) notFound();
  const items = collectFactItems(ctx);
  const locks = listFactLocks(pack.id);
  const confirmed = !!pack.facts_confirmed_at;

  const groups: { key: 'artist' | 'works' | 'cv' | 'contacts'; title: string }[] = [
    { key: 'artist', title: t(lang, 'facts.group.artist') },
    { key: 'works', title: t(lang, 'facts.group.works') },
    { key: 'cv', title: t(lang, 'facts.group.cv') },
    { key: 'contacts', title: t(lang, 'facts.group.contacts') },
  ];

  const labels: Record<string, string> = {
    title: t(lang, 'facts.title'),
    lead: t(lang, 'facts.lead'),
    protected: t(lang, 'facts.protected'),
    confirm: t(lang, 'facts.confirm'),
    confirmed: t(lang, 'facts.confirmed'),
    emptyOptional: t(lang, 'facts.empty.optional'),
    blocked: t(lang, 'facts.blocked'),
    error: t(lang, 'common.error'),
  };

  return (
    <div className="container container-wide stack stack-6">
      <div className="row-between">
        <div>
          <p className="overline">S7 · {t(lang, 'facts.title')}</p>
          <h1 style={{ marginTop: 8 }}>{t(lang, 'facts.title')}</h1>
          <p className="lead" style={{ marginTop: 8, maxWidth: 720 }}>
            {t(lang, 'facts.lead')}
          </p>
        </div>
        {confirmed && <span className="chip chip-success">{labels.confirmed}</span>}
      </div>

      <div className="alert alert-info">
        <span>
          {labels.emptyOptional}. {t(lang, 'landing.langs.text')}
        </span>
      </div>

      {groups.map((group) => {
        const rows = items.filter((item) => item.group === group.key);
        if (!rows.length) return null;
        return (
          <section className="card-flat" key={group.key}>
            <div className="card-header">
              <h3>{group.title}</h3>
              <span className="caption">{rows.length}</span>
            </div>
            <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: '32%' }}>Поле</th>
                    <th>Значение</th>
                    <th style={{ width: 220 }}>Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => {
                    const lock = row.protected
                      ? locks.find((l) => l.value_original === row.value)
                      : undefined;
                    return (
                      <tr key={`${group.key}-${index}`}>
                        <td className="muted">{row.label}</td>
                        <td style={{ whiteSpace: 'pre-wrap' }}>{row.value}</td>
                        <td>
                          {row.protected ? (
                            <span className="chip chip-accent">
                              <LockIcon /> {labels.protected}
                            </span>
                          ) : (
                            <span className="caption">—</span>
                          )}
                          {lock?.confirmed_at && <div className="caption" style={{ marginTop: 4 }}>✓</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      <FactsConfirm packId={pack.id} alreadyConfirmed={confirmed} labels={labels} />

      <div className="row">
        <Link href="/dashboard" className="btn btn-ghost">
          {t(lang, 'common.back')}
        </Link>
      </div>
    </div>
  );
}

function LockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
