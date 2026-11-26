import { getDb } from '@/lib/db';
import { buildPlaceholders, loadFactContext, substitute } from '@/lib/facts';
import { buildCvText, buildProseDraft, buildRiderText, buildWorkDraft, type Style } from '@/lib/generation';
import { fail, handleError, json, readJson, requireUser } from '@/lib/http';
import { generateProse, llmProviderName, tokensIn } from '@/lib/llm';
import type { Lang } from '@/lib/types';

const STYLES: Style[] = ['neutral', 'livelier', 'shorter', 'formal'];

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const user = requireUser();
    const db = getDb();
    const pack = db.prepare('SELECT * FROM packs WHERE id = ? AND user_id = ?').get(params.id, user.id) as
      | { id: string; languages: string }
      | undefined;
    if (!pack) return fail(404, 'Пакет не найден');

    const body = await readJson<{ type?: string; lang?: Lang; style?: string }>(req);
    const type = body.type || 'bio';
    const lang = body.lang;
    const style: Style = STYLES.includes(body.style as Style) ? (body.style as Style) : 'neutral';
    if (!lang) return fail(400, 'Не передан язык');

    const row = db
      .prepare('SELECT * FROM doc_texts WHERE pack_id = ? AND type = ? AND lang = ?')
      .get(params.id, type, lang) as { edited_by_user: number } | undefined;
    if (!row) return fail(404, 'Блок не найден');
    if (row.edited_by_user) {
      return fail(409, 'Блок редактировался вручную и не перезаписывается при перегенерации');
    }
    if (type === 'cv' || type === 'technical_rider') {
      return fail(400, 'Этот блок собирается из фактов и не перегенерируется');
    }

    const ctx = loadFactContext(user.id);
    if (!ctx) return fail(400, 'Профиль не найден');
    const placeholders = buildPlaceholders(ctx, lang);
    const map = placeholders.map;

    let draft = '';
    if (type === 'work_desc') draft = buildWorkDraft(style, lang, map, ctx);
    else if (type === 'bio' || type === 'statement' || type === 'press') draft = buildProseDraft(type, style, lang, map);
    else return fail(400, 'Неизвестный тип документа');

    let text = draft;
    if (llmProviderName() !== 'demo') {
      const result = await generateProse({
        type: type as 'bio' | 'statement' | 'press' | 'work_desc',
        style,
        tokens: tokensIn(draft),
        context: { themes: ctx.bioAnswers.themes, materials: ctx.bioAnswers.materials },
        draft,
        lang,
        user: { id: user.id, email: user.email, packId: params.id },
      });
      const missing = tokensIn(draft).filter((token) => !result.text.includes(`{${token}}`));
      if (!missing.length) text = result.text;
    }

    db.prepare(
      `UPDATE doc_texts SET content = ?, regeneration_style = ?, needs_review = ?
       WHERE pack_id = ? AND type = ? AND lang = ?`,
    ).run(substitute(text, map), style, placeholders.needsReview ? 1 : 0, params.id, type, lang);

    return json({ ok: true, content: substitute(text, map) });
  } catch (err) {
    return handleError(err);
  }
}
