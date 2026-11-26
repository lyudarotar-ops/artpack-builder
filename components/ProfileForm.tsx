'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';

type Row = { year: string; title: string; place: string; venue?: string; city?: string; country?: string; type?: 'solo' | 'group' };

export type ProfileInitial = {
  profile: {
    fio_full: string;
    alias: string;
    bio_source: string;
    portfolio_url: string;
    phone: string;
    email: string;
  };
  bioAnswers: { themes: string; materials: string; motivation: string; milestones: string; audience: string };
  education: Row[];
  exhibitions: Row[];
  grants: Row[];
  publications: Row[];
};

type Labels = Record<string, string>;

const DRAFT_KEY = 'artpack-profile-draft';

export function ProfileForm({ initial, labels }: { initial: ProfileInitial; labels: Labels }) {
  const router = useRouter();
  const [state, setState] = useState<ProfileInitial>(initial);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'offline' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [draftFound, setDraftFound] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { savedAt: string; data: ProfileInitial };
        if (parsed?.data) setDraftFound(true);
      } catch {
        /* ignore */
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: new Date().toISOString(), data: state }));
    if (!navigator.onLine) setStatus('offline');
  }, [state]);

  useEffect(() => {
    function offline() {
      setStatus('offline');
    }
    function online() {
      setStatus('idle');
    }
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }, []);

  function update(patch: Partial<ProfileInitial>) {
    setState((prev) => ({ ...prev, ...patch }));
    setStatus('idle');
  }

  function updateProfile(field: string, value: string) {
    setState((prev) => ({ ...prev, profile: { ...prev.profile, [field]: value } }));
    setStatus('idle');
  }

  function updateAnswer(field: string, value: string) {
    setState((prev) => ({ ...prev, bioAnswers: { ...prev.bioAnswers, [field]: value } }));
    setStatus('idle');
  }

  function setRow(list: keyof Pick<ProfileInitial, 'education' | 'exhibitions' | 'grants' | 'publications'>, index: number, field: string, value: string) {
    setState((prev) => {
      const rows = prev[list].map((row, i) => (i === index ? { ...row, [field]: value } : row));
      return { ...prev, [list]: rows };
    });
    setStatus('idle');
  }

  function addRow(list: keyof Pick<ProfileInitial, 'education' | 'exhibitions' | 'grants' | 'publications'>) {
    setState((prev) => ({ ...prev, [list]: [...prev[list], { year: '', title: '', place: '', venue: '', city: '', country: '', type: 'group' }] }));
    setStatus('idle');
  }

  function removeRow(list: keyof Pick<ProfileInitial, 'education' | 'exhibitions' | 'grants' | 'publications'>, index: number) {
    setState((prev) => ({ ...prev, [list]: prev[list].filter((_, i) => i !== index) }));
    setStatus('idle');
  }

  async function save() {
    if (state.profile.bio_source.length > 1000) {
      setError(labels.bioOverflow);
      return;
    }
    setStatus('saving');
    setError(null);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || labels.error);
        setStatus('error');
        return;
      }
      localStorage.removeItem(DRAFT_KEY);
      setDraftFound(false);
      setStatus('saved');
      router.refresh();
    } catch {
      setStatus('offline');
    }
  }

  const bioOver = state.profile.bio_source.length > 1000;

  return (
    <div className="stack stack-6">
      <div className="row-between">
        <div>
          <h1>{labels.title}</h1>
          <p className="caption" style={{ marginTop: 6 }}>
            {status === 'offline' ? labels.offline : labels.autosave}
          </p>
        </div>
        <button className="btn btn-primary" onClick={save} disabled={status === 'saving' || bioOver}>
          {status === 'saving' ? labels.saving : status === 'saved' ? labels.saved : labels.save}
        </button>
      </div>

      {draftFound && (
        <div className="alert alert-info">
          <span>{labels.offline}</span>
        </div>
      )}
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <section className="card stack stack-4">
        <h3>{labels.basic}</h3>
        <div className="grid-2">
          <div className="field">
            <label className="label" htmlFor="fio">{labels.fio}</label>
            <input id="fio" className="input" value={state.profile.fio_full} onChange={(e) => updateProfile('fio_full', e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="alias">{labels.alias}</label>
            <input id="alias" className="input" value={state.profile.alias} onChange={(e) => updateProfile('alias', e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="email">{labels.email}</label>
            <input id="email" className="input" type="email" value={state.profile.email} onChange={(e) => updateProfile('email', e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="phone">{labels.phone}</label>
            <input id="phone" className="input" value={state.profile.phone} onChange={(e) => updateProfile('phone', e.target.value)} />
          </div>
          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label className="label" htmlFor="portfolio">{labels.portfolio}</label>
            <input id="portfolio" className="input" value={state.profile.portfolio_url} onChange={(e) => updateProfile('portfolio_url', e.target.value)} />
          </div>
        </div>
      </section>

      <section className="card stack stack-4">
        <div className="row-between">
          <h3>{labels.bio}</h3>
          <span className={`counter ${bioOver ? 'over' : ''}`}>
            {state.profile.bio_source.length} / 1000 {labels.counter}
          </span>
        </div>
        <textarea
          className="textarea"
          style={{ minHeight: 180 }}
          value={state.profile.bio_source}
          aria-invalid={bioOver}
          onChange={(e) => updateProfile('bio_source', e.target.value)}
        />
        {bioOver && <p className="error-text">{labels.bioOverflow}</p>}
        <h4>{labels.answersTitle}</h4>
        <div className="stack stack-3">
          {(
            [
              ['themes', labels.themes],
              ['materials', labels.materials],
              ['motivation', labels.motivation],
              ['milestones', labels.milestones],
              ['audience', labels.audience],
            ] as const
          ).map(([key, label]) => (
            <div className="field" key={key}>
              <label className="label" htmlFor={`ans-${key}`}>{label}</label>
              <textarea
                id={`ans-${key}`}
                className="textarea"
                style={{ minHeight: 72 }}
                value={state.bioAnswers[key]}
                onChange={(e) => updateAnswer(key, e.target.value)}
              />
            </div>
          ))}
        </div>
      </section>

      <section className="card stack stack-4">
        <div className="row-between">
          <h3>{labels.eduTitle}</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => addRow('education')}>
            <Plus size={16} /> {labels.add}
          </button>
        </div>
        {state.education.map((row, i) => (
          <div className="grid-3" key={i} style={{ alignItems: 'end' }}>
            <div className="field">
              <label className="label">{labels.year}</label>
              <input className="input" value={row.year} onChange={(e) => setRow('education', i, 'year', e.target.value)} />
            </div>
            <div className="field" style={{ gridColumn: 'span 1' }}>
              <label className="label">{labels.name}</label>
              <input className="input" value={row.title} onChange={(e) => setRow('education', i, 'title', e.target.value)} />
            </div>
            <div className="field">
              <label className="label">{labels.place}</label>
              <div className="row">
                <input className="input" value={row.place} onChange={(e) => setRow('education', i, 'place', e.target.value)} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeRow('education', i)} aria-label={labels.delete}>
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </section>

      <section className="card stack stack-4">
        <div className="row-between">
          <h3>{labels.exhTitle}</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => addRow('exhibitions')}>
            <Plus size={16} /> {labels.add}
          </button>
        </div>
        {state.exhibitions.map((row, i) => (
          <div className="stack stack-3" key={i} style={{ borderTop: i ? '1px solid var(--line)' : 'none', paddingTop: i ? 16 : 0 }}>
            <div className="grid-3">
              <div className="field">
                <label className="label">{labels.year}</label>
                <input className="input" value={row.year} onChange={(e) => setRow('exhibitions', i, 'year', e.target.value)} />
              </div>
              <div className="field">
                <label className="label">{labels.name}</label>
                <input className="input" value={row.title} onChange={(e) => setRow('exhibitions', i, 'title', e.target.value)} />
              </div>
              <div className="field">
                <label className="label">{labels.type}</label>
                <select className="select" value={row.type || 'group'} onChange={(e) => setRow('exhibitions', i, 'type', e.target.value)}>
                  <option value="solo">{labels.solo}</option>
                  <option value="group">{labels.group}</option>
                </select>
              </div>
            </div>
            <div className="grid-3">
              <div className="field">
                <label className="label">{labels.venue}</label>
                <input className="input" value={row.venue || ''} onChange={(e) => setRow('exhibitions', i, 'venue', e.target.value)} />
              </div>
              <div className="field">
                <label className="label">{labels.city}</label>
                <input className="input" value={row.city || ''} onChange={(e) => setRow('exhibitions', i, 'city', e.target.value)} />
              </div>
              <div className="field">
                <label className="label">{labels.country}</label>
                <div className="row">
                  <input className="input" value={row.country || ''} onChange={(e) => setRow('exhibitions', i, 'country', e.target.value)} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeRow('exhibitions', i)} aria-label={labels.delete}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </section>

      {(
        [
          ['grants', labels.grantsTitle],
          ['publications', labels.pubsTitle],
        ] as const
      ).map(([list, title]) => (
        <section className="card stack stack-4" key={list}>
          <div className="row-between">
            <h3>{title}</h3>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => addRow(list)}>
              <Plus size={16} /> {labels.add}
            </button>
          </div>
          {state[list].map((row, i) => (
            <div className="grid-3" key={i} style={{ alignItems: 'end' }}>
              <div className="field">
                <label className="label">{labels.year}</label>
                <input className="input" value={row.year} onChange={(e) => setRow(list, i, 'year', e.target.value)} />
              </div>
              <div className="field">
                <label className="label">{labels.name}</label>
                <input className="input" value={row.title} onChange={(e) => setRow(list, i, 'title', e.target.value)} />
              </div>
              <div className="field">
                <label className="label">{labels.place}</label>
                <div className="row">
                  <input className="input" value={row.place} onChange={(e) => setRow(list, i, 'place', e.target.value)} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeRow(list, i)} aria-label={labels.delete}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </section>
      ))}

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-primary" onClick={save} disabled={status === 'saving' || bioOver}>
          {status === 'saving' ? labels.saving : labels.save}
        </button>
      </div>
    </div>
  );
}
