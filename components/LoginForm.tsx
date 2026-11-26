'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

type Labels = {
  loginTitle: string;
  registerTitle: string;
  email: string;
  password: string;
  consent: string;
  submitLogin: string;
  submitRegister: string;
  toRegister: string;
  toLogin: string;
  demo: string;
  errorEmail: string;
  errorPassword: string;
  errorConsent: string;
};

export function LoginForm({ initialMode, labels }: { initialMode: 'login' | 'register'; labels: Labels }) {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isRegister = mode === 'register';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError(labels.errorEmail);
      return;
    }
    if (password.length < 8) {
      setError(labels.errorPassword);
      return;
    }
    if (isRegister && !consent) {
      setError(labels.errorConsent);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(isRegister ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, consent }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Ошибка входа');
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Сервер недоступен. Проверьте соединение.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card stack stack-5">
      <div>
        <h1>{isRegister ? labels.registerTitle : labels.loginTitle}</h1>
        <p className="caption" style={{ marginTop: 8 }}>
          {labels.demo}
        </p>
      </div>

      <form className="stack stack-4" onSubmit={submit} noValidate>
        <div className="field">
          <label className="label" htmlFor="email">
            {labels.email}
          </label>
          <input
            id="email"
            className="input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!error && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)}
            required
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="password">
            {labels.password}
          </label>
          <input
            id="password"
            className="input"
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>
        {isRegister && (
          <label className="checkbox-row">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{labels.consent}</span>
          </label>
        )}
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
          {busy ? <span className="spinner" /> : isRegister ? labels.submitRegister : labels.submitLogin}
        </button>
      </form>

      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => {
          setMode(isRegister ? 'login' : 'register');
          setError(null);
        }}
      >
        {isRegister ? labels.toLogin : labels.toRegister}
      </button>
    </div>
  );
}
