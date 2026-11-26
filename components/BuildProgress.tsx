'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Labels = Record<string, string>;

const STAGES = ['texts', 'translation', 'layout'] as const;

export function BuildProgress({
  packId,
  initialStatus,
  initialStage,
  initialProgress,
  initialError,
  labels,
}: {
  packId: string;
  initialStatus: string;
  initialStage: string;
  initialProgress: number;
  initialError: string | null;
  labels: Labels;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [stage, setStage] = useState(initialStage);
  const [progress, setProgress] = useState(initialProgress);
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    timer.current = setInterval(async () => {
      const res = await fetch(`/api/packs/${packId}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        pack: { status: string; stage: string; progress: number; error: string | null };
      };
      setStatus(data.pack.status);
      setStage(data.pack.stage);
      setProgress(data.pack.progress);
      setError(data.pack.error);
      if (data.pack.status === 'ready') {
        if (timer.current) clearInterval(timer.current);
        router.push(`/pack/${packId}/result`);
      }
      if (data.pack.status === 'failed' || data.pack.status === 'blocked') {
        if (timer.current) clearInterval(timer.current);
      }
    }, 1500);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [packId, router]);

  async function retry() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/packs/${packId}/build`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) setError(data.error || labels.error);
    setStatus('queued');
    setBusy(false);
  }

  const activeIndex = STAGES.indexOf(stage as (typeof STAGES)[number]);
  const failed = status === 'failed' || status === 'blocked';
  const waiting = status === 'texts_ready' || status === 'draft';

  return (
    <div className="stack stack-6">
      <div>
        <p className="overline">S9 · {labels.title}</p>
        <h1 style={{ marginTop: 8 }}>{labels.title}</h1>
        <p className="caption" style={{ marginTop: 8 }}>
          {labels.wait}
        </p>
      </div>

      <div className="card stack stack-5">
        <div className="steps">
          {STAGES.map((item, index) => {
            const done = status === 'ready' || (activeIndex > index && activeIndex !== -1);
            const active = activeIndex === index && !failed;
            return (
              <div className="row" key={item} style={{ flex: 1 }}>
                <div className={`step ${done ? 'done' : ''} ${active ? 'active' : ''}`}>
                  <span className="step-dot">{done ? '✓' : index + 1}</span>
                  <span>{labels[item]}</span>
                </div>
                {index < STAGES.length - 1 && <div className="step-line" />}
              </div>
            );
          })}
        </div>

        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${failed ? 100 : progress}%`, background: failed ? 'var(--danger)' : undefined }} />
        </div>

        {failed && (
          <div className="alert alert-danger" role="alert">
            <div className="stack stack-2">
              <strong>{labels.failed}</strong>
              <span>{error || labels.error}</span>
            </div>
          </div>
        )}

        {waiting && !failed && (
          <div className="alert alert-info">
            <div className="row-between" style={{ width: '100%' }}>
              <span>{labels.readyToBuild}</span>
              <button className="btn btn-primary btn-sm" onClick={retry} disabled={busy}>
                {labels.retry}
              </button>
            </div>
          </div>
        )}

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {failed && (
            <button className="btn btn-accent" onClick={retry} disabled={busy}>
              {labels.retry}
            </button>
          )}
          {status === 'ready' && (
            <button className="btn btn-accent" onClick={() => router.push(`/pack/${packId}/result`)}>
              {labels.open}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
