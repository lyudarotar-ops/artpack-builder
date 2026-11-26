import assert from 'node:assert/strict';
import test from 'node:test';
import { missingTokens, substitute, verifyFacts, type FactContext } from '../lib/facts';

function ctx(overrides: Partial<FactContext> = {}): FactContext {
  return {
    profile: {
      user_id: 'u1',
      fio_full: 'Субботина Ольга Андреевна',
      alias: 'Ольга Субботина',
      bio_source: 'BIO',
      portfolio_url: 'https://example.com/olga',
      phone: '+7 921 000-00-00',
      email: 'olga@example.com',
      language_pref: 'ru',
      bio_answers: '{}',
      updated_at: '2026-01-01',
    },
    bioAnswers: { themes: 'свет', materials: 'масло', motivation: 'м', milestones: 'к', audience: 'з' },
    works: [
      {
        id: 'w1',
        user_id: 'u1',
        title: 'Зима',
        year: 2022,
        medium: 'Холст, масло',
        width_cm: 60,
        height_cm: 80,
        price: 45000,
        price_currency: 'RUB',
        price_on_request: 0,
        collection: '',
        image_id: null,
        sort_order: 0,
      },
    ],
    exhibitions: [
      {
        id: 'e1',
        user_id: 'u1',
        year: 2023,
        title: 'Тихая вода',
        venue: 'Артмуза',
        city: 'СПб',
        country: 'Россия',
        type: 'solo',
      },
    ],
    education: [{ id: 'ed1', user_id: 'u1', year: 2014, title: 'Академия художеств', place: 'СПб' }],
    grants: [],
    publications: [],
    ...overrides,
  };
}

test('substitute replaces known tokens and leaves unknown ones intact', () => {
  assert.equal(substitute('Привет, {NAME}!', { NAME: 'Ольга' }), 'Привет, Ольга!');
  assert.equal(substitute('{UNKNOWN} текст', {}), '{UNKNOWN} текст');
});

test('missingTokens reports unresolved placeholders', () => {
  assert.deepEqual(missingTokens('{A} {B} {A}', { A: 'x' }), ['B']);
});

test('fact diff passes when protected values are present', () => {
  const c = ctx();
  const result = verifyFacts(c, [
    { type: 'bio', lang: 'ru', content: 'Субботина Ольга Андреевна — художник. 2022 год.' },
    { type: 'work_desc', lang: 'ru', content: 'Зима (2022) — Холст, масло, 60×80 см.' },
    { type: 'cv', lang: 'ru', content: 'Тихая вода — Артмуза, 2023. Академия художеств, 2014.' },
  ]);
  assert.equal(result.ok, true, result.issues.join('; '));
});

test('fact diff blocks a document with an invented number', () => {
  const c = ctx();
  const result = verifyFacts(c, [
    { type: 'bio', lang: 'ru', content: 'Субботина Ольга Андреевна, 1991 год рождения.' },
    { type: 'work_desc', lang: 'ru', content: 'Зима (2022).' },
    { type: 'cv', lang: 'ru', content: 'Тихая вода (2023). Академия художеств.' },
  ]);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.includes('1991')));
});

test('fact diff blocks a document that lost the artist name', () => {
  const c = ctx();
  const result = verifyFacts(c, [
    { type: 'bio', lang: 'ru', content: 'Художник работает с маслом.' },
    { type: 'work_desc', lang: 'ru', content: 'Зима (2022).' },
    { type: 'cv', lang: 'ru', content: 'Тихая вода (2023). Академия художеств.' },
  ]);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.includes('имя художника')));
});

test('fact diff ignores phone numbers, e-mails and thousands separators', () => {
  const c = ctx();
  const result = verifyFacts(c, [
    {
      type: 'bio',
      lang: 'ru',
      content: 'Субботина Ольга Андреевна. Контакты: +7 921 000-00-00, olga@example.com. Портфолио: https://example.com/olga',
    },
    { type: 'work_desc', lang: 'ru', content: 'Зима (2022) — 45 000 ₽, 60×80 см.' },
    { type: 'work_desc', lang: 'en', content: 'Зима (2022) — $495, 23.6×31.5 in.' },
    { type: 'work_desc', lang: 'zh', content: 'Зима（2022）—— ¥3,555，23.6×31.5 英寸。' },
    { type: 'cv', lang: 'ru', content: 'Тихая вода (2023). Академия художеств.' },
  ]);
  assert.equal(result.ok, true, result.issues.join('; '));
});
