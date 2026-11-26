import Link from 'next/link';
import { getUILang, t } from '@/lib/i18n-server';
import { getCurrentUser, isSubscribed } from '@/lib/session';
import { LocaleSwitcher } from './LocaleSwitcher';
import { LogoutButton } from './LogoutButton';

export function NavBar({ active }: { active?: string }) {
  const lang = getUILang();
  const user = getCurrentUser();
  const subscribed = user ? isSubscribed(user) : false;

  return (
    <header className="nav">
      <div className="container nav-inner">
        <Link href={user ? '/dashboard' : '/'} className="brand">
          ArtPack<span>.</span>
        </Link>
        {user ? (
          <nav className="nav-links" aria-label="Main">
            <Link href="/dashboard" className={`nav-link ${active === 'dashboard' ? 'active' : ''}`}>
              {t(lang, 'nav.dashboard')}
            </Link>
            <Link href="/profile" className={`nav-link ${active === 'profile' ? 'active' : ''}`}>
              {t(lang, 'nav.profile')}
            </Link>
            <Link href="/works" className={`nav-link ${active === 'works' ? 'active' : ''}`}>
              {t(lang, 'nav.works')}
            </Link>
            <Link href="/billing" className={`nav-link ${active === 'billing' ? 'active' : ''}`}>
              {t(lang, 'nav.billing')}
            </Link>
            {!subscribed && (
              <span className="chip chip-warning small" title={t(lang, 'billing.trial')}>
                trial
              </span>
            )}
            <LocaleSwitcher current={lang} />
            <LogoutButton label={t(lang, 'nav.logout')} />
          </nav>
        ) : (
          <nav className="nav-links" aria-label="Main">
            <LocaleSwitcher current={lang} />
            <Link href="/login" className="nav-link">
              {t(lang, 'nav.login')}
            </Link>
            <Link href="/login?mode=register" className="btn btn-primary btn-sm">
              {t(lang, 'nav.start')}
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
