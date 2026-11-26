'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { DocText } from '@/lib/types';

type Labels = Record<string, string>;

const TYPES = ['bio', 'statement', 'cv', 'work_desc', 'technical_rider', 'press'] as const;
type DocType = (typeof TYPES)[number];

const TYPE_LABEL: Record<DocType, string> = {
  bio: 'bio',
  statement: 'statement',
  cv: 'cv',
  work_desc: 'works',
  technical_rider: 'rider',
  press: 'press',
};

export function Editor({
  packId,
  languages,
  initialTexts,
  initialStatus,
  labels,
}: {
  packId: string;
  languages: string[];
  initialTexts: DocText[];
  initialStatus: string;
  labels: Labels;
}) {
  const router = useRouter();
  const [texts, setTexts] = useState<DocText[]>(initialTexts);
  const [status, setStatus] = useState(initialStatus);
  const [lang, setLang] = useState(languages[0] || 'ru');
  const [type, setType] = useState<DocType>('bio');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const current = useMemo(
    () => texts.find((t) => t.type === type && t.lang === lang),
    [texts, type, lang],
  );

  useEffect(() => {
    setDraft(current?.content ?? '');
    setSaved(false);
  }, [current?.id, current?.content]);

  const load = useCallback(async () => {
    const res = await fetch(`/api/packs/${packId}`);
    if (!res.ok) return;
    const data = (await res.json()) as { pack: { status: string }; texts: DocText[] };
    setStatus(data.pack.status);
    if (data.texts.length) setTexts(data.texts);
    if (data.pack.status === 'texts_ready' || data.pack.status === 'ready') {
      if (pollRef.current) clearInterval(pollRef.current);
    }
  }, [packId]);

  useEffect(() => {
    if (texts.length === 0) {
      pollRef.current = setInterval(load, 1500);
      return () => {
        if (pollRef.current) clearInterval(pollRef.current);
      };
    }
    return undefined;
  }, [texts.length, load]);

  async function save() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/packs/${packId}/texts`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, lang, content: draft }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setNotice(data.error || labels.error);
        return;
      }
      setTexts((prev) =>
        prev.map((t) =>
          t.type === type && t.lang === lang ? { ...t, content: draft, edited_by_user: 1, needs_review: 0 } : t,
        ),
      );
      setSaved(true);
    } finally {
      setBusy(false);
    }
  }

  async function regenerate(style: 'livelier' | 'shorter' | 'formal') {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/packs/${packId}/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, lang, style }),
      });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok) {
        setNotice(data.error || labels.error);
        return;
      }
      setTexts((prev) =>
        prev.map((t) =>
          t.type === type && t.lang === lang
            ? { ...t, content: data.content || t.content, regeneration_style: style, needs_review: 0 }
            : t,
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function toBuild() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/packs/${packId}/build`, { method: 'POST' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setNotice(data.error || labels.error);
        return;
      }
      router.push(`/pack/${packId}/build`);
    } finally {
      setBusy(false);
    }
  }

  if (texts.length === 0) {
    return (
      <div className="stack stack-5">
        <h1>{labels.title}</h1>
        <div className="card stack stack-4">
          <div className="skeleton" style={{ height: 22, width: '40%' }} />
          <div className="skeleton" style={{ height: 14, width: '90%' }} />
          <div className="skeleton" style={{ height: 14, width: '85%' }} />
          <div className="skeleton" style={{ height: 14, width: '70%' }} />
          <p className="caption">
            {status === 'failed' ? labels.error : labels.generating}
          </p>
          {status === 'failed' && (
            <button className="btn btn-outline" onClick={load}>
              {labels.retry}
            </button>
          )}
        </div>
      </div>
    );
  }

  const locked = !!current?.edited_by_user;
  const isStatic = type === 'cv' || type === 'technical_rider';

  return (
    <div className="stack stack-5">
      <div className="row-between">
        <div>
          <p className="overline">S8 · {labels.title}</p>
          <h1 style={{ marginTop: 6 }}>{labels.title}</h1>
        </div>
        <div className="row">
          {languages.length > 1 && (
            <div className="segmented" role="group">
              {languages.map((code) => (
                <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}>
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
          )}
          <button className="btn btn-accent" onClick={toBuild} disabled={busy}>
            {labels.next}
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TYPES.map((t) => (
          <button
            key={t}
            className="tab"
            role="tab"
            aria-selected={type === t}
            onClick={() => setType(t)}
          >
            {labels[TYPE_LABEL[t]]}
          </button>
        ))}
      </div>

      <div className="row row-wrap" style={{ gap: 8 }}>
        {!isStatic && (
          <>
            <button className="btn btn-outline btn-sm" onClick={() => regenerate('livelier')} disabled={busy || locked}>
              {labels.livelier}
            </button>
            <button className="btn btn-outline btn-sm" onClick={() => regenerate('shorter')} disabled={busy || locked}>
              {labels.shorter}
            </button>
            <button className="btn btn-outline btn-sm" onClick={() => regenerate('formal')} disabled={busy || locked}>
              {labels.formal}
            </button>
          </>
        )}
        {locked && <span className="badge">{labels.edited}</span>}
        {!!current?.needs_review && <span className="chip chip-warning">{labels.needsReview}</span>}
        {isStatic && <span className="caption">{labels.staticHint}</span>}      </div>

      <textarea
        className="editor-textarea"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setSaved(false);
        }}
        aria-label={labels[TYPE_LABEL[type]]}
      />

      {notice && (
        <div className="alert alert-warning" role="alert">
          {notice}
        </div>
      )}

      <div className="row-between">
        <p className="caption" style={{ maxWidth: 560 }}>
          {labels.hint}
        </p>
        <div className="row">
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => navigator.clipboard?.writeText(draft)}
            type="button"
          >
            {labels.copy}
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy || saved}>
            {saved ? labels.saved : labels.save}
          </button>
        </div>
      </div>
    </div>
  );
}
