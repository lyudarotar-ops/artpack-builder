import { redirect, notFound } from 'next/navigation';
import { getUILang, t } from '@/lib/i18n-server';
import { getPack } from '@/lib/jobs';
import { requireUser } from '@/lib/http';
import { BuildProgress } from '@/components/BuildProgress';

export const dynamic = 'force-dynamic';

export default function BuildPage({ params }: { params: { id: string } }) {
  const user = requireUser();
  const lang = getUILang();
  const pack = getPack(params.id, user.id);
  if (!pack) notFound();
  if (!pack.facts_confirmed_at) redirect(`/pack/${pack.id}/facts`);

  const labels: Record<string, string> = {
    title: t(lang, 'build.title'),
    texts: t(lang, 'build.stage.texts'),
    translation: t(lang, 'build.stage.translation'),
    layout: t(lang, 'build.stage.layout'),
    wait: t(lang, 'build.wait'),
    failed: t(lang, 'build.failed'),
    retry: t(lang, 'build.retry'),
    open: t(lang, 'build.open'),
    readyToBuild: t(lang, 'editor.next'),
    error: t(lang, 'common.error'),
  };

  return (
    <div className="container container-form">
      <BuildProgress
        packId={pack.id}
        initialStatus={pack.status}
        initialStage={pack.stage}
        initialProgress={pack.progress}
        initialError={pack.error}
        labels={labels}
      />
    </div>
  );
}
