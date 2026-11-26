import type { Metadata } from 'next';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/source-serif-4/400.css';
import '@fontsource/source-serif-4/600.css';
import './globals.css';
import { getUILang } from '@/lib/i18n-server';

export const metadata: Metadata = {
  title: 'ArtPack Builder — выставочные документы на трёх языках',
  description:
    'BIO, Artist Statement, CV, портфолио-PDF и технический райдер на русском, английском и китайском. Факты остаются вашими.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = getUILang();
  return (
    <html lang={lang}>
      <body>{children}</body>
    </html>
  );
}
