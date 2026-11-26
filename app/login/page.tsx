import { NavBar } from '@/components/NavBar';
import { LoginForm } from '@/components/LoginForm';
import { getUILang, t } from '@/lib/i18n-server';
import { getCurrentUser } from '@/lib/session';
import { redirect } from 'next/navigation';

export default function LoginPage({ searchParams }: { searchParams: { mode?: string } }) {
  const user = getCurrentUser();
  if (user) redirect('/dashboard');
  const lang = getUILang();
  const initialMode = searchParams.mode === 'register' ? 'register' : 'login';

  return (
    <>
      <NavBar />
      <main className="page">
        <div className="container container-form">
          <LoginForm
            initialMode={initialMode}
            labels={{
              loginTitle: t(lang, 'auth.login.title'),
              registerTitle: t(lang, 'auth.register.title'),
              email: t(lang, 'auth.email'),
              password: t(lang, 'auth.password'),
              consent: t(lang, 'auth.consent'),
              submitLogin: t(lang, 'auth.submit.login'),
              submitRegister: t(lang, 'auth.submit.register'),
              toRegister: t(lang, 'auth.switch.to.register'),
              toLogin: t(lang, 'auth.switch.to.login'),
              demo: t(lang, 'auth.demo'),
              errorEmail: t(lang, 'auth.error.email'),
              errorPassword: t(lang, 'auth.error.password'),
              errorConsent: t(lang, 'auth.error.consent'),
            }}
          />
        </div>
      </main>
    </>
  );
}
