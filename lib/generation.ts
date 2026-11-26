import { SEGMENTS, HEADINGS, type Segment } from './corpus';
import { translateSegment } from './translate';
import { substitute } from './facts';
import type { DocType, Lang } from './types';
import type { FactContext } from './facts';

export type Style = 'neutral' | 'livelier' | 'shorter' | 'formal';

const BIO_SEGMENTS: Record<Style, string[]> = {
  neutral: ['bio.open', 'bio.materials', 'bio.method', 'bio.edu', 'bio.exh', 'bio.solo', 'bio.collections', 'bio.portfolio'],
  livelier: ['bio.open', 'bio.materials', 'bio.method', 'bio.livelier', 'bio.edu', 'bio.exh', 'bio.solo', 'bio.collections', 'bio.portfolio'],
  shorter: ['bio.open', 'bio.materials', 'bio.edu', 'bio.solo'],
  formal: ['bio.open.formal', 'bio.materials', 'bio.method', 'bio.edu', 'bio.exh', 'bio.solo', 'bio.collections', 'bio.portfolio'],
};

const STATEMENT_SEGMENTS: Record<Style, string[]> = {
  neutral: ['st.open', 'st.material', 'st.series', 'st.audience', 'st.milestones', 'st.motivation'],
  livelier: ['st.open', 'st.material', 'st.series', 'st.motivation', 'st.audience'],
  shorter: ['st.open', 'st.material', 'st.series'],
  formal: ['st.open', 'st.material', 'st.series', 'st.milestones', 'st.audience'],
};

const PRESS_SEGMENTS: Record<Style, string[]> = {
  neutral: ['pr.open', 'pr.focus', 'pr.method', 'pr.solo', 'pr.contacts'],
  livelier: ['pr.open', 'pr.focus', 'pr.method', 'bio.livelier', 'pr.solo', 'pr.contacts'],
  shorter: ['pr.open', 'pr.focus', 'pr.contacts'],
  formal: ['pr.open', 'pr.focus', 'pr.method', 'pr.solo', 'pr.contacts'],
};

function segmentText(segment: Segment, lang: Lang): string {
  if (lang === 'ru') return segment.ru;
  return translateSegment(segment.id, lang).text;
}

function renderSegments(ids: string[], lang: Lang, map: Record<string, string>, doSubstitute = true): string {
  const parts: string[] = [];
  for (const id of ids) {
    const segment = SEGMENTS[id];
    if (!segment) continue;
    if (segment.requires?.some((token) => !map[token])) continue;
    const text = segmentText(segment, lang);
    const resolved = doSubstitute ? substitute(text, map) : text;
    if (resolved.trim()) parts.push(resolved.trim());
  }
  return parts.join(' ');
}

export function buildProseSegments(type: 'bio' | 'statement' | 'press', style: Style, lang: Lang, map: Record<string, string>): string {
  const sets = type === 'bio' ? BIO_SEGMENTS : type === 'statement' ? STATEMENT_SEGMENTS : PRESS_SEGMENTS;
  return renderSegments(sets[style] ?? sets.neutral, lang, map);
}

/** Draft with unresolved `{TOKENS}` — the only thing an LLM is allowed to see. */
export function buildProseDraft(type: 'bio' | 'statement' | 'press', style: Style, lang: Lang, map: Record<string, string>): string {
  const sets = type === 'bio' ? BIO_SEGMENTS : type === 'statement' ? STATEMENT_SEGMENTS : PRESS_SEGMENTS;
  return renderSegments(sets[style] ?? sets.neutral, lang, map, false);
}

export function buildWorkDraft(style: Style, lang: Lang, map: Record<string, string>, ctx: FactContext): string {
  const blocks: string[] = [];
  ctx.works.forEach((_, index) => {
    const i = index + 1;
    const scoped: Record<string, string> = {};
    Object.keys(map).forEach((key) => {
      if (key.endsWith(`_${i}`)) scoped[key] = map[key];
    });
    const ids = ['wd.main'];
    if (map[`WORK_COLLECTION_${i}`]) ids.push('wd.collection');
    if (map[`WORK_PRICE_${i}`]) ids.push('wd.price');
    if (style !== 'shorter' && map.THEMES) ids.push('wd.note');
    const parts: string[] = [];
    for (const id of ids) {
      const segment = SEGMENTS[id];
      if (!segment) continue;
      const text = segmentText(segment, lang).replace(/_i\}/g, `_${i}}`);
      if (text.trim()) parts.push(text.trim());
    }
    if (parts.length) blocks.push(parts.join(' '));
  });
  return blocks.join('\n\n');
}

export function buildWorkDescriptions(style: Style, lang: Lang, map: Record<string, string>, ctx: FactContext): string {
  const blocks: string[] = [];
  ctx.works.forEach((_, index) => {
    const i = index + 1;
    const scoped: Record<string, string> = { ...map };
    // Rewrite generic `_i` tokens to the concrete work index.
    for (const key of Object.keys(scoped)) {
      if (key.endsWith('_i')) delete scoped[key];
    }
    Object.keys(map).forEach((key) => {
      if (key.endsWith(`_${i}`)) scoped[key] = map[key];
    });
    const ids = ['wd.main'];
    if (map[`WORK_COLLECTION_${i}`]) ids.push('wd.collection');
    if (map[`WORK_PRICE_${i}`]) ids.push('wd.price');
    if (style !== 'shorter' && map.THEMES) ids.push('wd.note');
    const parts: string[] = [];
    for (const id of ids) {
      const segment = SEGMENTS[id];
      if (!segment) continue;
      let text = segmentText(segment, lang).replace(/_i\}/g, `_${i}}`);
      const resolved = substitute(text, scoped);
      if (resolved.trim()) parts.push(resolved.trim());
    }
    if (parts.length) blocks.push(parts.join(' '));
  });
  return blocks.join('\n\n');
}

export function buildCvText(ctx: FactContext, lang: Lang): string {
  const h = (key: string) => HEADINGS[key][lang];
  const lines: string[] = [];

  if (ctx.education.length) {
    lines.push(h('education'));
    ctx.education.forEach((e) => {
      lines.push([e.year, e.title, e.place].filter(Boolean).join(' — '));
    });
    lines.push('');
  }
  if (ctx.exhibitions.length) {
    lines.push(h('exhibitions'));
    ctx.exhibitions.forEach((e) => {
      const typeLabel = HEADINGS[e.type === 'solo' ? 'solo' : 'group'][lang];
      lines.push(
        [e.year, e.title, e.venue, [e.city, e.country].filter(Boolean).join(', '), `(${typeLabel})`]
          .filter(Boolean)
          .join(' — '),
      );
    });
    lines.push('');
  }
  if (ctx.grants.length) {
    lines.push(h('grants'));
    ctx.grants.forEach((g) => lines.push([g.year, g.title, g.place].filter(Boolean).join(' — ')));
    lines.push('');
  }
  if (ctx.publications.length) {
    lines.push(h('publications'));
    ctx.publications.forEach((p) => lines.push([p.year, p.title, p.place].filter(Boolean).join(' — ')));
    lines.push('');
  }
  return lines.join('\n').trim();
}

export function buildRiderText(lang: Lang, map: Record<string, string>): string {
  const ids = ['rider.line1', 'rider.line2', 'rider.line3', 'rider.line4', 'rider.line5'];
  const body = ids
    .map((id) => SEGMENTS[id])
    .filter((s) => !s.requires?.some((token) => !map[token]))
    .map((s) => substitute(segmentText(s, lang), map))
    .join('\n');
  return body;
}

export function buildDocContent(
  type: DocType,
  style: Style,
  lang: Lang,
  map: Record<string, string>,
  ctx: FactContext,
): string {
  switch (type) {
    case 'bio':
    case 'statement':
    case 'press':
      return buildProseSegments(type, style, lang, map);
    case 'work_desc':
      return buildWorkDescriptions(style, lang, map, ctx);
    case 'cv':
      return buildCvText(ctx, lang);
    case 'technical_rider':
      return buildRiderText(lang, map);
    default:
      return '';
  }
}
