'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const LANGS = [
  { code: 'ru', label: 'Русский' },
  { code: 'en', label: 'English' },
  { code: 'zh', label: '中文' },
] as const;

export function NewPackForm({
  worksCount,
  profileReady,
  labels,
}: {
  worksCount: number;
  profileReady: boolean;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const [langs, setLangs] = useState<string[]>(['ru', 'en', 'zh']);
  const [mode, setMode] = useState<'single' | 'split'>('single');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pages = Math.max(1, Math.ceil(worksCount / 2)) + 6;

  function toggle(code: string) {
    setLangs((prev) => (prev.includes(code) ? prev.filter((l) => l !== code) : [...prev, code]));
  }

  async function submit() {
    if (!worksCount) {
      setError(labels.needWorks);
      return;
    }
    if (!langs.length) {
      setError(labels.language);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ languages: langs, pdfMode: mode }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setError(data.error || labels.error);
        return;
      }
      router.push(`/pack/${data.id}/facts`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack stack-6">
      <div>
        <h1>{labels.title}</h1>
        <p className="caption" style={{ marginTop: 8 }}>
          {worksCount} {labels.works} → ≈ {pages} {labels.pages}
        </p>
      </div>

      {!profileReady && (
        <div className="alert alert-warning">
          {labels.needProfile}
          <a href="/profile" style={{ marginLeft: 8 }}>
            {labels.title}
          </a>
        </div>
      )}

      <section className="card stack stack-4">
        <h3>{labels.language}</h3>
        <div className="row row-wrap">
          {LANGS.map((lang) => (
            <button
              key={lang.code}
              type="button"
              className={`chip ${langs.includes(lang.code) ? 'chip-accent' : ''}`}
              style={{ height: 40, padding: '0 16px', cursor: 'pointer', border: '1px solid var(--line)' }}
              aria-pressed={langs.includes(lang.code)}
              onClick={() => toggle(lang.code)}
            >
              {lang.label}
            </button>
          ))}
        </div>
        <p className="hint">
          {langs.length > 1
            ? 'Один пакет — три языка. Критические поля не переводятся без подтверждения.'
            : 'Один язык в пакете.'}
        </p>
      </section>

      <section className="card stack stack-4">
        <h3>{labels.mode}</h3>
        <div className="segmented" role="group">
          <button type="button" aria-pressed={mode === 'single'} onClick={() => setMode('single')}>
            {labels.single}
          </button>
          <button type="button" aria-pressed={mode === 'split'} onClick={() => setMode('split')}>
            {labels.split}
          </button>
        </div>
      </section>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <button className="btn btn-accent btn-block" onClick={submit} disabled={busy || !worksCount}>
        {busy ? <span className="spinner" /> : labels.submit}
      </button>
    </div>
  );
}
