import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, rgb, degrees, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { HEADINGS } from './corpus';
import { formatCaption, formatPrice } from './units';
import type { FactContext } from './facts';
import type { DocText, Lang, Pack, Work } from './types';

const A4 = { width: 595.28, height: 841.89 };
const MARGIN_X = 51; // 18 mm
const MARGIN_TOP = 45;
const MARGIN_BOTTOM = 45;
const CONTENT_WIDTH = A4.width - MARGIN_X * 2;

const INK = rgb(0.078, 0.082, 0.102);
const INK_2 = rgb(0.235, 0.247, 0.275);
const INK_3 = rgb(0.424, 0.439, 0.475);
const LINE = rgb(0.898, 0.882, 0.855);
const ACCENT = rgb(0.71, 0.314, 0.18);

const CJK_RE = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;

type FontSet = {
  serif: PDFFont;
  serifBold: PDFFont;
  sans: PDFFont;
  cjk: PDFFont;
  cjkBold: PDFFont;
};

type Seg = { text: string; cjk: boolean };

function splitSegments(text: string): Seg[] {
  const out: Seg[] = [];
  let buffer = '';
  let bufferCjk: boolean | null = null;
  for (const ch of text) {
    const isCjk = CJK_RE.test(ch);
    if (bufferCjk === null || isCjk === bufferCjk) {
      buffer += ch;
      bufferCjk = isCjk;
    } else {
      out.push({ text: buffer, cjk: bufferCjk });
      buffer = ch;
      bufferCjk = isCjk;
    }
  }
  if (buffer) out.push({ text: buffer, cjk: bufferCjk ?? false });
  return out;
}

function fontFor(fonts: FontSet, seg: Seg, bold: boolean): PDFFont {
  if (seg.cjk) return bold ? fonts.cjkBold : fonts.cjk;
  return bold ? fonts.serifBold : fonts.serif;
}

function widthOf(fonts: FontSet, text: string, size: number, bold: boolean): number {
  return splitSegments(text).reduce((sum, seg) => {
    return sum + fontFor(fonts, seg, bold).widthOfTextAtSize(seg.text, size);
  }, 0);
}

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const re = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]+\s*/g;
  const matches = text.match(re);
  if (matches) tokens.push(...matches);
  return tokens;
}

function wrapText(fonts: FontSet, text: string, size: number, maxWidth: number, bold = false): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    const tokens = tokenize(paragraph);
    let current = '';
    for (const token of tokens) {
      const candidate = current + token;
      if (widthOf(fonts, candidate, size, bold) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current.trimEnd());
        current = token.trimStart();
      }
    }
    if (current.trim()) lines.push(current.trimEnd());
  }
  return lines;
}

function drawMixed(page: PDFPage, fonts: FontSet, text: string, x: number, y: number, size: number, bold: boolean, color = INK) {
  let cursor = x;
  for (const seg of splitSegments(text)) {
    const font = fontFor(fonts, seg, bold);
    page.drawText(seg.text, { x: cursor, y, size, font, color });
    cursor += font.widthOfTextAtSize(seg.text, size);
  }
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  return rgb(
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  );
}

async function loadFonts(doc: PDFDocument, needsCjk: boolean): Promise<FontSet> {
  doc.registerFontkit(fontkit);
  const dir = path.join(process.cwd(), 'assets', 'fonts');
  const read = (name: string) => fs.readFileSync(path.join(dir, name));
  const serif = await doc.embedFont(read('SourceSerif4-Regular.ttf'), { subset: true });
  const serifBold = await doc.embedFont(read('SourceSerif4-Semibold.ttf'), { subset: true });
  const sans = await doc.embedFont(read('NotoSans-Regular.ttf'), { subset: true });
  // fontkit crashes when a CFF (OTF) font is embedded but no glyph is used, so CJK fonts
  // are embedded only when the document actually contains CJK characters.
  if (!needsCjk) {
    return { serif, serifBold, sans, cjk: sans, cjkBold: serifBold };
  }
  const cjk = await doc.embedFont(read('NotoSansSC-Regular.otf'), { subset: true });
  const cjkBold = await doc.embedFont(read('NotoSansSC-Bold.otf'), { subset: true });
  return { serif, serifBold, sans, cjk, cjkBold };
}

/** True when any of the strings contains a CJK character that needs the CJK font. */
export function hasCjk(...texts: (string | null | undefined)[]): boolean {
  return texts.some((text) => !!text && CJK_RE.test(text));
}

type Builder = {
  doc: PDFDocument;
  fonts: FontSet;
  page: PDFPage;
  y: number;
  pageIndex: number;
  section: string;
  artist: string;
  lang: Lang;
  watermark: boolean;
  pages: PDFPage[];
};

function addPage(b: Builder, section: string) {
  const page = b.doc.addPage([A4.width, A4.height]);
  b.page = page;
  b.pages.push(page);
  b.pageIndex += 1;
  b.section = section;
  b.y = A4.height - MARGIN_TOP - 28;
  // Header
  drawMixed(page, b.fonts, b.artist, MARGIN_X, A4.height - MARGIN_TOP, 8, false, INK_3);
  drawMixed(page, b.fonts, section.toUpperCase(), A4.width - MARGIN_X - widthOf(b.fonts, section.toUpperCase(), 8, false), A4.height - MARGIN_TOP, 8, false, INK_3);
  page.drawLine({
    start: { x: MARGIN_X, y: A4.height - MARGIN_TOP - 6 },
    end: { x: A4.width - MARGIN_X, y: A4.height - MARGIN_TOP - 6 },
    thickness: 0.5,
    color: LINE,
  });
  // Footer
  const label = String(b.pageIndex);
  drawMixed(page, b.fonts, label, A4.width / 2 - widthOf(b.fonts, label, 8, false) / 2, MARGIN_BOTTOM - 16, 8, false, INK_3);
  drawMixed(page, b.fonts, 'ArtPack Builder', MARGIN_X, MARGIN_BOTTOM - 16, 8, false, INK_3);
  if (b.watermark) {
    const text = 'ОБРАЗЕЦ · SAMPLE · 样例';
    const size = 52;
    const w = widthOf(b.fonts, text, size, false);
    page.drawText('ОБРАЗЕЦ', {
      x: (A4.width - w) / 2 + 120,
      y: A4.height / 2 - 90,
      size,
      font: b.fonts.serif,
      color: hexToRgb('#B5502E'),
      opacity: 0.08,
      rotate: degrees(32),
    });
    page.drawText('SAMPLE', {
      x: (A4.width - w) / 2 - 40,
      y: A4.height / 2 + 40,
      size,
      font: b.fonts.serif,
      color: hexToRgb('#B5502E'),
      opacity: 0.08,
      rotate: degrees(32),
    });
    page.drawText('样例', {
      x: (A4.width - w) / 2 + 60,
      y: A4.height / 2 + 170,
      size,
      font: b.fonts.cjk,
      color: hexToRgb('#B5502E'),
      opacity: 0.08,
      rotate: degrees(32),
    });
  }
}

function ensureSpace(b: Builder, height: number) {
  if (b.y - height < MARGIN_BOTTOM + 18) {
    addPage(b, b.section);
  }
}

function drawParagraphs(
  b: Builder,
  text: string,
  opts: { size?: number; lineHeight?: number; bold?: boolean; color?: ReturnType<typeof rgb>; gap?: number } = {},
) {
  const size = opts.size ?? 11;
  const lineHeight = opts.lineHeight ?? 16.5;
  const gap = opts.gap ?? 8;
  const paragraphs = text.split(/\n{2,}/);
  for (const paragraph of paragraphs) {
    const lines = wrapText(b.fonts, paragraph.trim(), size, CONTENT_WIDTH, opts.bold);
    for (const line of lines) {
      ensureSpace(b, lineHeight);
      if (line) drawMixed(b.page, b.fonts, line, MARGIN_X, b.y, size, !!opts.bold, opts.color ?? INK);
      b.y -= lineHeight;
    }
    b.y -= gap;
  }
}

function drawSectionTitle(b: Builder, title: string) {
  ensureSpace(b, 46);
  drawMixed(b.page, b.fonts, title, MARGIN_X, b.y, 20, true, INK);
  b.y -= 10;
  b.page.drawLine({
    start: { x: MARGIN_X, y: b.y },
    end: { x: MARGIN_X + 64, y: b.y },
    thickness: 1,
    color: ACCENT,
  });
  b.y -= 24;
}

async function drawCover(b: Builder, ctx: FactContext, lang: Lang) {
  const page = b.doc.addPage([A4.width, A4.height]);
  b.page = page;
  b.pages.push(page);
  b.pageIndex += 1;
  const p = ctx.profile;
  const name = p.fio_full || p.alias;
  page.drawRectangle({ x: 0, y: A4.height - 12, width: A4.width, height: 12, color: ACCENT });
  drawMixed(page, b.fonts, 'ARTPACK', MARGIN_X, A4.height - 90, 10, true, ACCENT);
  drawMixed(page, b.fonts, lang === 'ru' ? 'ВЫСТАВОЧНЫЙ ПАКЕТ' : lang === 'en' ? 'EXHIBITION PACK' : '展览资料包', MARGIN_X, A4.height - 108, 9, false, INK_3);

  let y = A4.height - 220;
  for (const line of wrapText(b.fonts, name, 30, CONTENT_WIDTH, true)) {
    drawMixed(page, b.fonts, line, MARGIN_X, y, 30, true, INK);
    y -= 36;
  }
  if (p.alias && p.alias !== name) {
    drawMixed(page, b.fonts, p.alias, MARGIN_X, y, 13, false, INK_2);
    y -= 22;
  }
  y -= 30;
  page.drawLine({ start: { x: MARGIN_X, y }, end: { x: MARGIN_X + 90, y }, thickness: 1, color: LINE });
  y -= 28;

  const contacts = [
    p.email,
    p.phone,
    p.portfolio_url,
  ].filter(Boolean);
  for (const contact of contacts) {
    drawMixed(page, b.fonts, contact, MARGIN_X, y, 10, false, INK_2);
    y -= 16;
  }

  // Work preview strip (single work image, if available)
  const first = ctx.works.find((w) => w.image_id);
  if (first) {
    const image = await tryEmbedImage(b.doc, first);
    if (image) {
      const maxW = CONTENT_WIDTH;
      const maxH = 330;
      const scale = Math.min(maxW / image.width, maxH / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      page.drawImage(image, { x: (A4.width - w) / 2, y: MARGIN_BOTTOM + 70, width: w, height: h });
    }
  }
  drawMixed(page, b.fonts, `${new Date().getFullYear()}`, A4.width - MARGIN_X - 24, MARGIN_BOTTOM - 16, 8, false, INK_3);
  if (b.watermark) {
    drawMixed(page, b.fonts, 'ОБРАЗЕЦ · SAMPLE · 样例', A4.width / 2 - 110, 60, 10, false, ACCENT);
  }
}

async function tryEmbedImage(doc: PDFDocument, work: Work): Promise<PDFImage | null> {
  if (!work.image_id) return null;
  const db = (await import('./db')).getDb();
  const row = db.prepare('SELECT path FROM images WHERE id = ?').get(work.image_id) as { path: string } | undefined;
  if (!row || !fs.existsSync(row.path)) return null;
  try {
    return await doc.embedJpg(fs.readFileSync(row.path));
  } catch {
    return null;
  }
}

async function drawWorks(b: Builder, ctx: FactContext, lang: Lang) {
  const perPage = 2;
  for (let index = 0; index < ctx.works.length; index += 1) {
    if (index % perPage === 0) {
      addPage(b, HEADINGS.work_desc[lang]);
      drawSectionTitle(b, HEADINGS.work_desc[lang]);
    }
    const work = ctx.works[index];
    const image = await tryEmbedImage(b.doc, work);
    const slotHeight = 330;
    ensureSpace(b, slotHeight + 70);
    if (image) {
      const maxW = CONTENT_WIDTH;
      const maxH = slotHeight;
      const scale = Math.min(maxW / image.width, maxH / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      b.page.drawImage(image, { x: (A4.width - w) / 2, y: b.y - h, width: w, height: h });
      b.y -= h + 10;
    } else {
      b.page.drawRectangle({
        x: MARGIN_X,
        y: b.y - 180,
        width: CONTENT_WIDTH,
        height: 180,
        borderColor: LINE,
        borderWidth: 0.5,
      });
      drawMixed(b.page, b.fonts, work.title, MARGIN_X + 12, b.y - 100, 10, false, INK_3);
      b.y -= 190;
    }
    const caption = formatCaption(ctx.profile.fio_full || ctx.profile.alias, work, lang);
    for (const line of wrapText(b.fonts, caption, 10, CONTENT_WIDTH)) {
      drawMixed(b.page, b.fonts, line, MARGIN_X, b.y, 10, false, INK_2);
      b.y -= 13;
    }
    const price = formatPrice(
      { price: work.price, currency: work.price_currency, onRequest: !!work.price_on_request },
      lang,
    );
    if (price) {
      drawMixed(b.page, b.fonts, price, MARGIN_X, b.y, 10, false, INK_2);
      b.y -= 13;
    }
    if (work.collection) {
      drawMixed(b.page, b.fonts, work.collection, MARGIN_X, b.y, 9, false, INK_3);
      b.y -= 13;
    }
    b.y -= 24;
  }
}

function docContent(docs: DocText[], type: string, lang: Lang): string {
  return docs.find((d) => d.type === type && d.lang === lang)?.content ?? '';
}

async function renderLanguage(
  doc: PDFDocument,
  fonts: FontSet,
  ctx: FactContext,
  docs: DocText[],
  lang: Lang,
  watermark: boolean,
  firstPageIndex: number,
) {
  const b: Builder = {
    doc,
    fonts,
    page: doc.getPages()[0],
    y: A4.height - MARGIN_TOP,
    pageIndex: firstPageIndex,
    section: '',
    artist: ctx.profile.fio_full || ctx.profile.alias,
    lang,
    watermark,
    pages: doc.getPages(),
  };

  await drawCover(b, ctx, lang);
  addPage(b, HEADINGS.bio[lang]);
  drawSectionTitle(b, HEADINGS.bio[lang]);
  drawParagraphs(b, docContent(docs, 'bio', lang), { size: 11, lineHeight: 17 });

  addPage(b, HEADINGS.statement[lang]);
  drawSectionTitle(b, HEADINGS.statement[lang]);
  drawParagraphs(b, docContent(docs, 'statement', lang), { size: 11.5, lineHeight: 18 });

  addPage(b, HEADINGS.cv[lang]);
  drawSectionTitle(b, HEADINGS.cv[lang]);
  drawParagraphs(b, docContent(docs, 'cv', lang), { size: 9.5, lineHeight: 14, gap: 4 });

  await drawWorks(b, ctx, lang);

  addPage(b, HEADINGS.technical_rider[lang]);
  drawSectionTitle(b, HEADINGS.technical_rider[lang]);
  drawParagraphs(b, docContent(docs, 'technical_rider', lang), { size: 10, lineHeight: 15 });

  addPage(b, HEADINGS.press[lang]);
  drawSectionTitle(b, HEADINGS.press[lang]);
  drawParagraphs(b, docContent(docs, 'press', lang), { size: 10.5, lineHeight: 16 });

  return b.pages.length;
}

export async function renderPackPdf(options: {
  ctx: FactContext;
  docs: DocText[];
  langs: Lang[];
  single: boolean;
  watermark: boolean;
}): Promise<{ lang: Lang | 'all'; bytes: Uint8Array }[]> {
  const { ctx, docs, langs, single, watermark } = options;
  const results: { lang: Lang | 'all'; bytes: Uint8Array }[] = [];

  const needsCjk = hasCjk(
    ...docs.map((d) => d.content),
    ...ctx.works.map((w) => w.title),
    ...ctx.exhibitions.map((e) => e.title),
    ...ctx.education.map((e) => e.title),
    ...ctx.publications.map((p) => p.title),
    ctx.profile.fio_full,
    ctx.profile.alias,
    ...(langs.includes('zh') ? ['zh'] : []),
  );

  if (single) {
    const doc = await PDFDocument.create();
    const fonts = await loadFonts(doc, needsCjk);
    let pageIndex = 0;
    for (const lang of langs) {
      pageIndex = await renderLanguage(doc, fonts, ctx, docs, lang, watermark, pageIndex);
    }
    doc.setTitle(`ArtPack — ${ctx.profile.fio_full || ctx.profile.alias}`);
    doc.setAuthor(ctx.profile.fio_full || ctx.profile.alias);
    results.push({ lang: 'all', bytes: await doc.save() });
  } else {
    for (const lang of langs) {
      const doc = await PDFDocument.create();
      const fonts = await loadFonts(doc, needsCjk);
      await renderLanguage(doc, fonts, ctx, docs, lang, watermark, 0);
      doc.setTitle(`ArtPack (${lang}) — ${ctx.profile.fio_full || ctx.profile.alias}`);
      doc.setAuthor(ctx.profile.fio_full || ctx.profile.alias);
      results.push({ lang, bytes: await doc.save() });
    }
  }
  return results;
}
