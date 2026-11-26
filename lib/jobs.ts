import fs from 'node:fs';
import path from 'node:path';
import { getDb, newId, nowIso, dataDir } from './db';
import { buildPlaceholders, loadFactContext, substitute, verifyFacts, type FactContext } from './facts';
import { buildCvText, buildProseDraft, buildRiderText, buildWorkDraft, type Style } from './generation';
import { generateProse, llmProviderName, tokensIn } from './llm';
import { renderPackPdf } from './pdf';
import type { DocText, Lang, Pack } from './types';

const DOC_TYPES = ['bio', 'statement', 'press', 'work_desc'] as const;
const ALL_LANGS: Lang[] = ['ru', 'en', 'zh'];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stageDelay(ms: number) {
  return process.env.ART_PACK_INSTANT === '1' ? 0 : ms;
}

export function getPack(packId: string, userId?: string): Pack | null {
  const db = getDb();
  const row = userId
    ? (db.prepare('SELECT * FROM packs WHERE id = ? AND user_id = ?').get(packId, userId) as Pack | undefined)
    : (db.prepare('SELECT * FROM packs WHERE id = ?').get(packId) as Pack | undefined);
  return row ?? null;
}

export function listPackTexts(packId: string): DocText[] {
  return getDb().prepare('SELECT * FROM doc_texts WHERE pack_id = ? ORDER BY rowid').all(packId) as DocText[];
}

function updatePack(packId: string, fields: Partial<Pack>) {
  const entries = Object.entries(fields);
  if (!entries.length) return;
  const set = entries.map(([key]) => `${key} = ?`).join(', ');
  getDb()
    .prepare(`UPDATE packs SET ${set} WHERE id = ?`)
    .run(...entries.map(([, value]) => value), packId);
}

function upsertText(packId: string, type: string, lang: Lang, content: string, style: string, needsReview: boolean) {
  const db = getDb();
  db.prepare(
    `INSERT INTO doc_texts (id, pack_id, type, lang, content, edited_by_user, regeneration_style, needs_review)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)
     ON CONFLICT(pack_id, type, lang) DO UPDATE SET
       content = excluded.content,
       needs_review = excluded.needs_review,
       regeneration_style = excluded.regeneration_style
     WHERE doc_texts.edited_by_user = 0`,
  ).run(newId('doc'), packId, type, lang, content, style, needsReview ? 1 : 0);
}

async function generateLanguage(
  packId: string,
  ctx: FactContext,
  lang: Lang,
  style: Style,
  user?: { id: string; email: string },
): Promise<void> {
  const placeholders = buildPlaceholders(ctx, lang);
  const map = placeholders.map;
  const context = {
    themes: ctx.bioAnswers.themes,
    materials: ctx.bioAnswers.materials,
    audience: ctx.bioAnswers.audience,
  };

  for (const type of DOC_TYPES) {
    let draft: string;
    if (type === 'work_desc') draft = buildWorkDraft(style, lang, map, ctx);
    else draft = buildProseDraft(type, style, lang, map);
    if (!draft.trim()) {
      upsertText(packId, type, lang, '', style, placeholders.needsReview);
      continue;
    }
    const tokens = tokensIn(draft);
    let text = draft;
    if (llmProviderName() !== 'demo') {
      const result = await generateProse({ type, style, tokens, context, draft, lang, user: user ? { ...user, packId } : undefined });
      // If the model dropped a placeholder, we keep the deterministic draft.
      const missing = tokens.filter((token) => !result.text.includes(`{${token}}`));
      if (!missing.length) text = result.text;
    }
    upsertText(packId, type, lang, substitute(text, map), style, placeholders.needsReview);
  }

  upsertText(packId, 'cv', lang, buildCvText(ctx, lang), style, false);
  upsertText(packId, 'technical_rider', lang, buildRiderText(lang, map), style, false);
}

/** Get the email of a user by id (for VK usage reports). */
function getUserEmail(userId: string): string {
  const row = getDb().prepare('SELECT email FROM users WHERE id = ?').get(userId) as { email: string } | undefined;
  return row?.email || userId;
}

export async function runGeneration(packId: string): Promise<void> {
  const pack = getPack(packId);
  if (!pack) return;
  if (!pack.facts_confirmed_at) {
    updatePack(packId, { status: 'blocked', error: 'Сборка заблокирована: факты не подтверждены', stage: 'facts' });
    return;
  }
  try {
    updatePack(packId, { status: 'running', stage: 'texts', progress: 10, error: null });
    const ctx = loadFactContext(pack.user_id);
    if (!ctx) throw new Error('Профиль не найден');
    const langs = (JSON.parse(pack.languages) as Lang[]).filter((l) => ALL_LANGS.includes(l));
    if (!langs.length) throw new Error('Не выбран ни один язык');

    const user = { id: pack.user_id, email: getUserEmail(pack.user_id) };
    for (const lang of langs) {
      await generateLanguage(packId, ctx, lang, 'neutral', user);
    }
    await sleep(stageDelay(900));
    updatePack(packId, { stage: 'translation', progress: 55 });
    await sleep(stageDelay(900));
    updatePack(packId, { status: 'texts_ready', stage: 'texts_ready', progress: 100, error: null });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[generate] failed', err);
    updatePack(packId, {
      status: 'failed',
      stage: 'error',
      error: err instanceof Error ? err.message : 'Неизвестная ошибка генерации',
    });
  }
}

export async function runBuild(packId: string): Promise<void> {
  const db = getDb();
  const pack = getPack(packId);
  if (!pack) return;

  if (!pack.facts_confirmed_at) {
    updatePack(packId, { status: 'blocked', error: 'Сборка заблокирована: факты не подтверждены', stage: 'facts' });
    return;
  }

  try {
    updatePack(packId, { status: 'running', stage: 'texts', progress: 10, error: null });
    const ctx = loadFactContext(pack.user_id);
    if (!ctx) throw new Error('Профиль не найден');

    const langs = (JSON.parse(pack.languages) as Lang[]).filter((l) => ALL_LANGS.includes(l));
    if (!langs.length) throw new Error('Не выбран ни один язык');

    const existing = listPackTexts(packId);
    if (existing.length === 0) {
      const user = { id: pack.user_id, email: getUserEmail(pack.user_id) };
      for (const lang of langs) {
        await generateLanguage(packId, ctx, lang, 'neutral', user);
      }
      await sleep(stageDelay(900));
    }

    updatePack(packId, { stage: 'translation', progress: 45 });
    await sleep(stageDelay(900));

    const docs = listPackTexts(packId);
    const verification = verifyFacts(ctx, docs.map((d) => ({ type: d.type, lang: d.lang, content: d.content })));
    if (!verification.ok) {
      updatePack(packId, {
        status: 'blocked',
        stage: 'layout',
        progress: 60,
        error: verification.issues.slice(0, 4).join(' · '),
      });
      return;
    }

    updatePack(packId, { stage: 'layout', progress: 75 });
    const rendered = await renderPackPdf({
      ctx,
      docs,
      langs,
      single: pack.pdf_mode === 'single',
      watermark: !!pack.trial_flag,
    });

    // Remove previous files of this pack
    const old = db.prepare('SELECT * FROM pack_files WHERE pack_id = ?').all(packId) as { path: string }[];
    for (const file of old) {
      try {
        fs.unlinkSync(file.path);
      } catch {
        /* ignore */
      }
    }
    db.prepare('DELETE FROM pack_files WHERE pack_id = ?').run(packId);

    const dir = dataDir('packs');
    fs.mkdirSync(dir, { recursive: true });
    const insertFile = db.prepare(
      'INSERT INTO pack_files (id, pack_id, lang, filename, path, size) VALUES (?, ?, ?, ?, ?, ?)',
    );
    for (const file of rendered) {
      const filename = `${packId}-${file.lang}.pdf`;
      const filePath = path.join(dir, filename);
      fs.writeFileSync(filePath, file.bytes);
      insertFile.run(newId('pf'), packId, file.lang, filename, filePath, file.bytes.length);
    }

    updatePack(packId, {
      status: 'ready',
      stage: 'done',
      progress: 100,
      generated_at: nowIso(),
      error: null,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[build] failed', err);
    updatePack(packId, {
      status: 'failed',
      stage: 'error',
      error: err instanceof Error ? err.message : 'Неизвестная ошибка сборки',
    });
  }
}

export function startBuild(packId: string): void {
  // Fire-and-forget background build; progress is persisted in the packs table.
  setTimeout(() => {
    void runBuild(packId);
  }, 10);
}

export function startGeneration(packId: string): void {
  setTimeout(() => {
    void runGeneration(packId);
  }, 10);
}

export function packFiles(packId: string): { lang: string; filename: string; path: string; size: number }[] {
  return getDb()
    .prepare('SELECT lang, filename, path, size FROM pack_files WHERE pack_id = ?')
    .all(packId) as { lang: string; filename: string; path: string; size: number }[];
}
