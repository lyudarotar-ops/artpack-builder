'use client';

import Link from 'next/link';

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ru">
      <body>
        <main style={{ padding: 48, fontFamily: 'system-ui, sans-serif' }}>
          <h1>Что-то пошло не так</h1>
          <p style={{ color: '#6c7079' }}>Попробуйте обновить страницу или вернуться в кабинет.</p>
          <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
            <button onClick={reset} style={{ padding: '12px 20px', background: '#14151a', color: '#fff', border: 0, borderRadius: 4 }}>
              Повторить
            </button>
            <Link href="/dashboard" style={{ padding: '12px 20px', border: '1px solid #cfc9bf', borderRadius: 4, color: '#14151a' }}>
              В кабинет
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
