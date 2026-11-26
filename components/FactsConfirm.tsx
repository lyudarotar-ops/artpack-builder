'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function FactsConfirm({
  packId,
  alreadyConfirmed,
  labels,
}: {
  packId: string;
  alreadyConfirmed: boolean;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const [checked, setChecked] = useState(alreadyConfirmed);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (!checked) {
      setError(labels.blocked);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/packs/${packId}/confirm-facts`, { method: 'POST' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || labels.error);
        return;
      }
      router.push(`/pack/${packId}/editor`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card stack stack-4" style={{ borderColor: 'var(--accent)' }}>
      <label className="checkbox-row">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        <span>
          <strong>{labels.confirm}</strong>
        </span>
      </label>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <div className="row-between">
        <p className="caption" style={{ maxWidth: 520 }}>
          {labels.lead}
        </p>
        <button className="btn btn-accent" onClick={confirm} disabled={busy || !checked}>
          {busy ? <span className="spinner" /> : labels.confirm}
        </button>
      </div>
    </div>
  );
}
