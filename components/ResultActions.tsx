'use client';

import { useState } from 'react';

export function ResultActions({
  packId,
  defaultEmail,
  labels,
}: {
  packId: string;
  defaultEmail: string;
  labels: Record<string, string>;
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [link, setLink] = useState<string | null>(null);
  const [mock, setMock] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setState('sending');
    setError(null);
    try {
      const res = await fetch('/api/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId, email }),
      });
      const data = (await res.json()) as { link?: string; mock?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || labels.error);
        setState('error');
        return;
      }
      setLink(data.link || null);
      setMock(!!data.mock);
      setState('sent');
    } catch {
      setError(labels.error);
      setState('error');
    }
  }

  return (
    <div className="stack stack-3">
      <div className="row row-wrap">
        <input
          className="input"
          style={{ maxWidth: 280 }}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label={labels.email}
        />
        <button className="btn btn-outline" onClick={send} disabled={state === 'sending'}>
          {state === 'sending' ? '…' : labels.email}
        </button>
      </div>
      {state === 'sent' && (
        <div className="alert alert-success">
          <div className="stack stack-2">
            <span>{mock ? labels.emailMock : labels.emailSent}</span>
            {link && (
              <a href={link} target="_blank" rel="noreferrer">
                {link}
              </a>
            )}
          </div>
        </div>
      )}
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
