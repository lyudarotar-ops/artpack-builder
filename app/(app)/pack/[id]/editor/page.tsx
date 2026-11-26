import { redirect, notFound } from 'next/navigation';
import { getUILang, t } from '@/lib/i18n-server';
import { getPack, listPackTexts } from '@/lib/jobs';
import { requireUser } from '@/lib/http';
import { Editor } from '@/components/Editor';

export const dynamic = 'force-dynamic';

export default function EditorPage({ params }: { params: { id: string } }) {
  const user = requireUser();
  const lang = getUILang();
  const pack = getPack(params.id, user.id);
  if (!pack) notFound();
  if (!pack.facts_confirmed_at) redirect(`/pack/${pack.id}/facts`);

  const texts = listPackTexts(pack.id);
  const languages = JSON.parse(pack.languages) as string[];

  const labels: Record<string, string> = {
    title: t(lang, 'editor.title'),
    bio: t(lang, 'editor.bio'),
    statement: t(lang, 'editor.statement'),
    cv: t(lang, 'editor.cv'),
    works: t(lang, 'editor.works'),
    rider: t(lang, 'editor.rider'),
    press: t(lang, 'editor.press'),
    livelier: t(lang, 'editor.livelier'),
    shorter: t(lang, 'editor.shorter'),
    formal: t(lang, 'editor.formal'),
    edited: t(lang, 'editor.edited'),
    needsReview: t(lang, 'editor.needsReview'),
    regenerate: t(lang, 'editor.regenerate'),
    save: t(lang, 'editor.save'),
    saved: t(lang, 'common.saved'),
    hint: t(lang, 'editor.hint'),
    next: t(lang, 'editor.next'),
    copy: t(lang, 'common.copy'),
    error: t(lang, 'common.error'),
    retry: t(lang, 'common.retry'),
    generating: t(lang, 'build.stage.texts'),
    staticHint: t(lang, 'editor.staticHint'),
  };

  return (
    <div className="container container-wide">
      <Editor
        packId={pack.id}
        languages={languages}
        initialTexts={texts}
        initialStatus={pack.status}
        labels={labels}
      />
    </div>
  );
}
