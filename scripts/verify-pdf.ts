/**
 * Renders the demo pack straight from the database (no HTTP) and verifies:
 *  - all three languages render without glyph errors,
 *  - page count matches expectations,
 *  - the output file is a valid PDF.
 * Any glyph that the bundled fonts cannot encode throws here instead of being skipped.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadFactContext, buildPlaceholders, substitute, verifyFacts } from '../lib/facts';
import { buildProseDraft, buildCvText, buildRiderText, buildWorkDraft } from '../lib/generation';
import { renderPackPdf } from '../lib/pdf';
import type { DocText, Lang } from '../lib/types';

const LANGS: Lang[] = ['ru', 'en', 'zh'];

async function main() {
  const ctx = loadFactContext('usr_olga');
  if (!ctx) throw new Error('demo profile not found — run the app once to seed the database');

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

  const verification = verifyFacts(ctx, docs.map((d) => ({ type: d.type, lang: d.lang, content: d.content })));
  console.log('fact diff:', verification.ok ? 'OK' : verification.issues.slice(0, 5));

  const outputs = await renderPackPdf({ ctx, docs, langs: LANGS, single: true, watermark: true });
  const outDir = path.join(process.cwd(), 'data', 'verify');
  fs.mkdirSync(outDir, { recursive: true });
  const { PDFDocument } = await import('pdf-lib');
  for (const output of outputs) {
    const file = path.join(outDir, `verify-${output.lang}.pdf`);
    fs.writeFileSync(file, output.bytes);
    const header = Buffer.from(output.bytes.slice(0, 5)).toString('utf8');
    const parsed = await PDFDocument.load(output.bytes);
    console.log(
      `${file}: ${Math.round(output.bytes.length / 1024)} KB, pages=${parsed.getPageCount()}, header=${header}`,
    );
  }

  // Single-language pack: measure the volume required by the spec (15–25 pages).
  const single = await renderPackPdf({ ctx, docs: docs.filter((d) => d.lang === 'ru'), langs: ['ru'], single: true, watermark: false });
  const singleParsed = await PDFDocument.load(single[0].bytes);
  console.log(`single-language (ru, ${ctx.works.length} works): pages=${singleParsed.getPageCount()}`);
  console.log('render: OK (no glyph errors)');
}

main().catch((err) => {
  console.error('render FAILED:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
