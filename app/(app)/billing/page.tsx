import { getUILang, t } from '@/lib/i18n-server';
import { isSubscribed } from '@/lib/session';
import { requireUser } from '@/lib/http';
import { BillingActions } from '@/components/BillingActions';
import { DeleteAccount } from '@/components/DeleteAccount';

export const dynamic = 'force-dynamic';

export default function BillingPage() {
  const user = requireUser();
  const lang = getUILang();
  const subscribed = isSubscribed(user);

  const labels: Record<string, string> = {
    title: t(lang, 'billing.title'),
    status: t(lang, 'billing.status'),
    trial: t(lang, 'billing.trial'),
    active: t(lang, 'billing.active'),
    cancelled: t(lang, 'billing.cancelled'),
    expired: t(lang, 'billing.expired'),
    subscribe: t(lang, 'billing.subscribe'),
    cancel: t(lang, 'billing.cancel'),
    cancelConfirm: t(lang, 'billing.cancel.confirm'),
    cancelledMessage: t(lang, 'billing.cancelled'),
    demo: t(lang, 'billing.demo'),
    paid: t(lang, 'billing.paid'),
    error: t(lang, 'common.error'),
  };

  const statusLabel =
    user.subscription_status === 'active'
      ? labels.active
      : user.subscription_status === 'cancelled'
        ? labels.cancelled
        : user.subscription_status === 'expired'
          ? labels.expired
          : labels.trial;

  return (
    <div className="container container-form stack stack-6">
      <div>
        <p className="overline">S11 · {labels.title}</p>
        <h1 style={{ marginTop: 8 }}>{labels.title}</h1>
      </div>

      <div className="card stack stack-4">
        <div className="row-between">
          <span className="overline">{labels.status}</span>
          <span className={subscribed ? 'chip chip-success' : 'chip chip-warning'}>
            {user.subscription_status}
          </span>
        </div>
        <p style={{ fontFamily: 'var(--font-serif)', fontSize: 24 }}>{statusLabel}</p>
        {user.subscription_until && (
          <p className="caption">
            {new Date(user.subscription_until).toLocaleDateString()}
          </p>
        )}
        <BillingActions status={user.subscription_status} labels={labels} />
        <p className="caption">{labels.demo}</p>
      </div>

      <div className="card stack stack-4">
        <h3>{t(lang, 'account.title')}</h3>
        <DeleteAccount
          labels={{
            delete: t(lang, 'account.delete'),
            confirm: t(lang, 'account.delete.confirm'),
            error: t(lang, 'common.error'),
          }}
        />
      </div>
    </div>
  );
}
