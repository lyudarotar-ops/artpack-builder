'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function BillingActions({
  status,
  labels,
}: {
  status: string;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function checkout() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/billing', { method: 'POST' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || labels.error);
        return;
      }
      setMessage(labels.paid);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!confirm(labels.cancelConfirm)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/billing', { method: 'DELETE' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || labels.error);
        return;
      }
      setMessage(labels.cancelledMessage);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack stack-3">
      <div className="row row-wrap">
        {status !== 'active' && (
          <button className="btn btn-accent" onClick={checkout} disabled={busy}>
            {labels.subscribe}
          </button>
        )}
        {status === 'active' && (
          <button className="btn btn-outline" onClick={cancel} disabled={busy}>
            {labels.cancel}
          </button>
        )}
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
