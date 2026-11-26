import { getDb } from './db';
import { translateTerm } from './translate';
import { formatPrice, formatSize } from './units';
import type { BioAnswers, CvEntry, Exhibition, FactLock, Lang, Profile, Work } from './types';

export type FactContext = {
  profile: Profile;
  bioAnswers: BioAnswers;
  works: Work[];
  exhibitions: Exhibition[];
  education: CvEntry[];
  grants: CvEntry[];
  publications: CvEntry[];
};

export type Placeholders = {
  map: Record<string, string>;
  needsReview: boolean;
};

export function loadFactContext(userId: string): FactContext | null {
  const db = getDb();
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as Profile | undefined;
  if (!profile) return null;
  let bioAnswers: BioAnswers = { themes: '', materials: '', motivation: '', milestones: '', audience: '' };
  try {
    bioAnswers = { ...bioAnswers, ...JSON.parse(profile.bio_answers || '{}') };
  } catch {
    /* keep defaults */
  }
  const works = db.prepare('SELECT * FROM works WHERE user_id = ? ORDER BY sort_order, rowid').all(userId) as Work[];
  const exhibitions = db
    .prepare('SELECT * FROM exhibitions WHERE user_id = ? ORDER BY year DESC')
    .all(userId) as Exhibition[];
  const education = db.prepare('SELECT * FROM education WHERE user_id = ? ORDER BY year DESC').all(userId) as CvEntry[];
  const grants = db.prepare('SELECT * FROM grants WHERE user_id = ? ORDER BY year DESC').all(userId) as CvEntry[];
  const publications = db
    .prepare('SELECT * FROM publications WHERE user_id = ? ORDER BY year DESC')
    .all(userId) as CvEntry[];
  return { profile, bioAnswers, works, exhibitions, education, grants, publications };
}

function free(value: string, lang: Lang, state: { needsReview: boolean }): string {
  const result = translateTerm(value, lang);
  if (!result.translated) state.needsReview = true;
  return result.value;
}

export function buildPlaceholders(ctx: FactContext, lang: Lang): Placeholders {
  const state = { needsReview: false };
  const map: Record<string, string> = {};
  const p = ctx.profile;

  map.ARTIST_NAME = p.fio_full || p.alias || '';
  map.ALIAS = p.alias || p.fio_full || '';
  map.EMAIL = p.email || '';
  map.PHONE = p.phone || '';
  map.PORTFOLIO = p.portfolio_url || '';
  map.THEMES = free(ctx.bioAnswers.themes, lang, state);
  map.MATERIALS = free(ctx.bioAnswers.materials, lang, state);
  map.MOTIVATION = free(ctx.bioAnswers.motivation, lang, state);
  map.MILESTONES = free(ctx.bioAnswers.milestones, lang, state);
  map.AUDIENCE = free(ctx.bioAnswers.audience, lang, state);

  if (ctx.education[0]) {
    const e = ctx.education[0];
    map.EDU_1 = [e.title, e.year ? `(${e.year})` : '', e.place ? `, ${e.place}` : ''].filter(Boolean).join(' ');
  }

  const [exh1, exh2] = ctx.exhibitions;
  if (exh1) {
    map.EXH_1_TITLE = exh1.title;
    map.EXH_1_VENUE = exh1.venue;
    map.EXH_1_YEAR = exh1.year ? String(exh1.year) : '';
  }
  if (exh2) {
    map.EXH_2_TITLE = exh2.title;
    map.EXH_2_VENUE = exh2.venue;
    map.EXH_2_YEAR = exh2.year ? String(exh2.year) : '';
  }

  const solo = ctx.exhibitions.find((e) => e.type === 'solo');
  if (solo) {
    map.SOLO_TITLE = solo.title;
    map.SOLO_VENUE = solo.venue;
    map.SOLO_YEAR = solo.year ? String(solo.year) : '';
  }

  ctx.works.forEach((w, index) => {
    const i = index + 1;
    map[`WORK_TITLE_${i}`] = w.title;
    map[`WORK_YEAR_${i}`] = w.year ? String(w.year) : '';
    map[`WORK_MEDIUM_${i}`] = free(w.medium, lang, state);
    map[`WORK_SIZE_${i}`] = formatSize(w.width_cm, w.height_cm, lang);
    map[`WORK_PRICE_${i}`] = formatPrice(
      { price: w.price, currency: w.price_currency, onRequest: !!w.price_on_request },
      lang,
    );
    map[`WORK_COLLECTION_${i}`] = free(w.collection, lang, state);
  });

  return { map, needsReview: state.needsReview };
}

export function substitute(text: string, map: Record<string, string>): string {
  return text.replace(/\{([A-Z0-9_]+)\}/g, (match, key: string) => {
    const value = map[key];
    return value === undefined ? match : value;
  });
}

export function missingTokens(text: string, map: Record<string, string>): string[] {
  const tokens = Array.from(text.matchAll(/\{([A-Z0-9_]+)\}/g)).map((m) => m[1]);
  return Array.from(new Set(tokens.filter((token) => !map[token])));
}

export type FactItem = {
  group: 'artist' | 'works' | 'cv' | 'contacts';
  label: string;
  value: string;
  protected: boolean;
};

export function collectFactItems(ctx: FactContext): FactItem[] {
  const items: FactItem[] = [];
  const p = ctx.profile;
  items.push({ group: 'artist', label: 'ФИО', value: p.fio_full, protected: true });
  items.push({ group: 'artist', label: 'Псевдоним', value: p.alias, protected: true });
  items.push({ group: 'artist', label: 'BIO (источник)', value: p.bio_source, protected: false });
  items.push({ group: 'artist', label: 'Темы', value: ctx.bioAnswers.themes, protected: false });
  items.push({ group: 'artist', label: 'Материалы', value: ctx.bioAnswers.materials, protected: false });
  items.push({ group: 'contacts', label: 'E-mail', value: p.email, protected: true });
  items.push({ group: 'contacts', label: 'Телефон', value: p.phone, protected: true });
  items.push({ group: 'contacts', label: 'Портфолио', value: p.portfolio_url, protected: false });

  ctx.works.forEach((w, i) => {
    items.push({ group: 'works', label: `Работа ${i + 1}: название`, value: w.title, protected: true });
    items.push({ group: 'works', label: `Работа ${i + 1}: год`, value: w.year ? String(w.year) : '', protected: true });
    items.push({ group: 'works', label: `Работа ${i + 1}: техника`, value: w.medium, protected: false });
    items.push({
      group: 'works',
      label: `Работа ${i + 1}: размер`,
      value: w.width_cm && w.height_cm ? `${w.width_cm}×${w.height_cm} см` : '',
      protected: true,
    });
    if (w.price !== null) {
      items.push({ group: 'works', label: `Работа ${i + 1}: цена`, value: `${w.price} ${w.price_currency}`, protected: true });
    }
    if (w.collection) {
      items.push({ group: 'works', label: `Работа ${i + 1}: коллекция`, value: w.collection, protected: false });
    }
  });

  ctx.education.forEach((e) => {
    items.push({
      group: 'cv',
      label: 'Образование',
      value: [e.year, e.title, e.place].filter(Boolean).join(' — '),
      protected: true,
    });
  });
  ctx.exhibitions.forEach((e) => {
    items.push({
      group: 'cv',
      label: e.type === 'solo' ? 'Выставка (персональная)' : 'Выставка (групповая)',
      value: [e.year, e.title, e.venue, e.city, e.country].filter(Boolean).join(' — '),
      protected: true,
    });
  });
  ctx.grants.forEach((g) => {
    items.push({ group: 'cv', label: 'Грант/резиденция', value: [g.year, g.title, g.place].filter(Boolean).join(' — '), protected: true });
  });
  ctx.publications.forEach((p2) => {
    items.push({ group: 'cv', label: 'Публикация', value: [p2.year, p2.title, p2.place].filter(Boolean).join(' — '), protected: true });
  });

  return items.filter((item) => item.value.trim().length > 0);
}

export function createFactLocks(packId: string, ctx: FactContext): void {
  const db = getDb();
  const insert = db.prepare(
    `INSERT INTO fact_locks (id, pack_id, entity_ref, field, value_original, protected)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const id = () => `fl_${Math.random().toString(36).slice(2, 12)}`;
  const rows: [string, string, string, number][] = [];
  rows.push(['artist', 'fio_full', ctx.profile.fio_full, 1]);
  rows.push(['artist', 'alias', ctx.profile.alias, 1]);
  ctx.works.forEach((w) => rows.push([`work:${w.id}`, 'title', w.title, 1]));
  ctx.exhibitions.forEach((e) => rows.push([`exhibition:${e.id}`, 'title', e.title, 1]));
  ctx.education.forEach((e) => rows.push([`education:${e.id}`, 'title', e.title, 1]));
  ctx.publications.forEach((e) => rows.push([`publication:${e.id}`, 'title', e.title, 1]));

  const tx = db.transaction(() => {
    for (const [ref, field, value, prot] of rows) {
      if (!value) continue;
      insert.run(id(), packId, ref, field, value, prot);
    }
  });
  tx();
}

export function listFactLocks(packId: string): FactLock[] {
  return getDb().prepare('SELECT * FROM fact_locks WHERE pack_id = ? ORDER BY rowid').all(packId) as FactLock[];
}

export type VerifyResult = { ok: boolean; issues: string[] };

/**
 * Deterministic fact diff:
 * 1. Every protected value must be present in the documents where it belongs.
 * 2. Generated prose must not contain numbers absent from the fact base.
 */
export function verifyFacts(ctx: FactContext, docs: { type: string; lang: Lang; content: string }[]): VerifyResult {
  const issues: string[] = [];
  const artist = ctx.profile.fio_full || ctx.profile.alias;

  const byType = (type: string, lang?: Lang) =>
    docs.filter((d) => d.type === type && (!lang || d.lang === lang));

  const langs: Lang[] = ['ru', 'en', 'zh'];

  for (const lang of langs) {
    const bio = byType('bio', lang)[0];
    if (bio && artist && !bio.content.includes(artist)) {
      issues.push(`BIO (${lang}): отсутствует имя художника «${artist}»`);
    }
    const workDesc = byType('work_desc', lang)[0];
    for (const w of ctx.works) {
      if (workDesc && !workDesc.content.includes(w.title)) {
        issues.push(`Описания работ (${lang}): отсутствует название «${w.title}»`);
      }
    }
    const cv = byType('cv', lang)[0];
    for (const e of ctx.exhibitions) {
      if (cv && !cv.content.includes(e.title)) {
        issues.push(`CV (${lang}): отсутствует выставка «${e.title}»`);
      }
    }
    for (const e of ctx.education) {
      if (cv && !cv.content.includes(e.title)) {
        issues.push(`CV (${lang}): отсутствует образование «${e.title}»`);
      }
    }
  }

  const allowed = new Set<number>();
  const add = (n: number) => {
    if (Number.isFinite(n)) allowed.add(Math.round(n));
  };
  ctx.works.forEach((w) => {
    if (w.year) add(w.year);
    if (w.width_cm) {
      add(w.width_cm);
      add(w.width_cm / 2.54);
    }
    if (w.height_cm) {
      add(w.height_cm);
      add(w.height_cm / 2.54);
    }
    if (w.price) {
      add(w.price);
      add(w.price * 0.011);
      add(w.price * 0.079);
    }
  });
  ctx.exhibitions.forEach((e) => e.year && add(e.year));
  ctx.education.forEach((e) => e.year && add(e.year));
  ctx.grants.forEach((e) => e.year && add(e.year));
  ctx.publications.forEach((e) => e.year && add(e.year));
  // Common numeric ranges from the technical rider are fixed by the template.
  [8, 12, 3000, 3500, 18, 22, 45, 55].forEach(add);

  for (const doc of docs) {
    if (!['bio', 'statement', 'press', 'work_desc'].includes(doc.type)) continue;
    // Strip contacts and URLs, then normalize thousands separators before extracting numbers.
    let cleaned = doc.content
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' ')
      .replace(/\+?\d[\d\s\-()]{7,}\d/g, ' ');
    // "3,555" / "3 555" / "3\u00a0555" are thousands separators, not decimals.
    let previous = '';
    while (previous !== cleaned) {
      previous = cleaned;
      cleaned = cleaned.replace(/(\d)[,\s\u00a0\u202f](?=\d{3}(\D|$))/g, '$1');
    }
    const numbers = Array.from(cleaned.matchAll(/\d+(?:[.,]\d+)?/g)).map((m) =>
      Number(m[0].replace(',', '.')),
    );
    for (const n of numbers) {
      const rounded = Math.round(n);
      const near = Array.from(allowed).some((a) => Math.abs(a - rounded) <= 1);
      if (!near) {
        issues.push(`Документ «${doc.type}» (${doc.lang}): число ${m0(n)} отсутствует в фактах`);
      }
    }
  }

  return { ok: issues.length === 0, issues: Array.from(new Set(issues)) };
}

function m0(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}
