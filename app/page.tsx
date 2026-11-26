import Link from 'next/link';
import { NavBar } from '@/components/NavBar';
import { getUILang, t } from '@/lib/i18n-server';
import { getCurrentUser } from '@/lib/session';

export default function LandingPage() {
  const lang = getUILang();
  const user = getCurrentUser();

  return (
    <>
      <NavBar />
      <main>
        <section className="container hero">
          <p className="overline" style={{ marginBottom: 16 }}>
            ArtPack Builder
          </p>
          <h1>{t(lang, 'landing.hero.title')}</h1>
          <p className="lead">{t(lang, 'landing.hero.lead')}</p>
          <div className="hero-actions">
            <Link href={user ? '/dashboard' : '/login?mode=register'} className="btn btn-accent">
              {t(lang, 'landing.hero.cta')}
            </Link>
            <Link href="/login" className="btn btn-outline">
              {t(lang, 'landing.hero.secondary')}
            </Link>
          </div>
          <p className="caption" style={{ marginTop: 20 }}>
            {t(lang, 'auth.demo')}
          </p>
        </section>

        <section className="section">
          <div className="container">
            <h2 style={{ marginBottom: 32 }}>{t(lang, 'landing.pains.title')}</h2>
            <div className="grid-3">
              {[1, 2, 3].map((n) => (
                <div className="pain" key={n}>
                  <div className="num">0{n}</div>
                  <h3 style={{ marginTop: 12 }}>{t(lang, `landing.pain.${n}.title`)}</h3>
                  <p className="small" style={{ marginTop: 8, color: 'var(--ink-2)' }}>
                    {t(lang, `landing.pain.${n}.text`)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <div className="row-between" style={{ marginBottom: 24 }}>
              <h2>{t(lang, 'landing.docs.title')}</h2>
              <span className="chip">7 documents</span>
            </div>
            <div className="docs-list">
              {['bio', 'statement', 'cv', 'portfolio', 'captions', 'rider', 'press'].map((key) => (
                <div className="doc-item" key={key}>
                  {t(lang, `landing.docs.${key}`)}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <h2>{t(lang, 'landing.langs.title')}</h2>
            <p className="lead" style={{ maxWidth: 640, marginTop: 12 }}>
              {t(lang, 'landing.langs.text')}
            </p>
            <div className="row" style={{ marginTop: 24, gap: 12 }}>
              <span className="chip chip-accent">Русский</span>
              <span className="chip chip-accent">English</span>
              <span className="chip chip-accent">中文</span>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <h2 style={{ marginBottom: 32 }}>{t(lang, 'landing.pricing.title')}</h2>
            <div className="grid-2">
              <div className="price-card">
                <p className="overline">{t(lang, 'landing.pricing.trial')}</p>
                <p className="price" style={{ marginTop: 8 }}>
                  {t(lang, 'landing.pricing.trial.price')}
                </p>
                <p className="small" style={{ marginTop: 8, color: 'var(--ink-2)' }}>
                  {t(lang, 'landing.pricing.trial.text')}
                </p>
                <Link href="/login?mode=register" className="btn btn-outline btn-block" style={{ marginTop: 24 }}>
                  {t(lang, 'landing.pricing.cta')}
                </Link>
              </div>
              <div className="price-card featured">
                <p className="overline">{t(lang, 'landing.pricing.sub')}</p>
                <p className="price" style={{ marginTop: 8 }}>
                  {t(lang, 'landing.pricing.sub.price')}
                </p>
                <p className="small" style={{ marginTop: 8, color: 'var(--ink-2)' }}>
                  {t(lang, 'landing.pricing.sub.text')}
                </p>
                <Link href="/login?mode=register" className="btn btn-primary btn-block" style={{ marginTop: 24 }}>
                  {t(lang, 'landing.pricing.cta')}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="footer">
        <div className="container">{t(lang, 'landing.footer')}</div>
      </footer>
    </>
  );
}
