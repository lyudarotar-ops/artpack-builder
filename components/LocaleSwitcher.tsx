'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { UI_LANGS, uiLangLabel, type UILang } from '@/lib/i18n';

export function LocaleSwitcher({ current }: { current: UILang }) {
  const router = useRouter();
  const [lang, setLang] = useState<UILang>(current);

  async function change(next: UILang) {
    setLang(next);
    await fetch('/api/locale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locale: next }),
    });
    router.refresh();
  }

  return (
    <div className="lang-switch" role="group" aria-label="Interface language">
      {UI_LANGS.map((code) => (
        <button key={code} type="button" aria-pressed={lang === code} onClick={() => change(code)}>
          {uiLangLabel(code)}
        </button>
      ))}
    </div>
  );
}
