/**
 * Reproduces repeated PDF renders in one process.
 * Verifies that a second build does not crash inside fontkit subsetting.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { loadFactContext, buildPlaceholders, substitute } from '../lib/facts';
import { buildProseDraft, buildCvText, buildRiderText, buildWorkDraft } from '../lib/generation';
import { renderPackPdf } from '../lib/pdf';
import type { DocText, Lang } from '../lib/types';

const LANGS: Lang[] = ['ru', 'en', 'zh'];

async function main() {
  const ctx = loadFactContext('usr_olga');
  if (!ctx) throw new Error('demo profile not found');

  const docs: DocText[] = [];
  for (const lang of LANGS) {
    const { map } = buildPlaceholders(ctx, lang);
    const mk = (type: string, content: string): DocText => ({
      id: `${type}-${lang}`,
      pack_id: 'verify',
      type: type as DocText['type'],
      lang,
      content,
      edited_by_user: 0,
      regeneration_style: 'neutral',
      needs_review: 0,
    });
    docs.push(mk('bio', substitute(buildProseDraft('bio', 'neutral', lang, map), map)));
    docs.push(mk('statement', substitute(buildProseDraft('statement', 'neutral', lang, map), map)));
    docs.push(mk('press', substitute(buildProseDraft('press', 'neutral', lang, map), map)));
    docs.push(mk('work_desc', substitute(buildWorkDraft('neutral', lang, map, ctx), map)));
    docs.push(mk('cv', buildCvText(ctx, lang)));
    docs.push(mk('technical_rider', buildRiderText(lang, map)));
  }

  for (let round = 1; round <= 3; round += 1) {
    for (const lang of LANGS) {
      const out = await renderPackPdf({
        ctx,
        docs: docs.filter((d) => d.lang === lang),
        langs: [lang],
        single: true,
        watermark: round % 2 === 1,
      });
      const parsed = await PDFDocument.load(out[0].bytes);
      console.log(
        `round ${round} ${lang}: pages=${parsed.getPageCount()} size=${Math.round(out[0].bytes.length / 1024)}KB`,
      );
    }
  }

  const multi = await renderPackPdf({ ctx, docs, langs: LANGS, single: true, watermark: true });
  const parsedMulti = await PDFDocument.load(multi[0].bytes);
  console.log(`multi-language: pages=${parsedMulti.getPageCount()} size=${Math.round(multi[0].bytes.length / 1024)}KB`);
  fs.mkdirSync(path.join(process.cwd(), 'data', 'verify'), { recursive: true });
  fs.writeFileSync(path.join(process.cwd(), 'data', 'verify', 'repeat-all.pdf'), multi[0].bytes);
  console.log('repeat renders: OK');
}

main().catch((err) => {
  console.error('FAILED:', err instanceof Error ? `${err.name}: ${err.message}` : err);
  process.exitCode = 1;
});
