import assert from 'node:assert/strict';
import test from 'node:test';
import { isLowResolution, readJpegSize, LOW_RES_SHORT_SIDE } from '../lib/jpeg';
import { translateTerm, translationProviderName } from '../lib/translate';
import { buildPlaceholders } from '../lib/facts';
import { buildProseDraft, buildCvText } from '../lib/generation';
import type { FactContext } from '../lib/facts';

/** Minimal valid JPEG header: SOI + APP0 + SOF0 with the given dimensions. */
function jpegHeader(width: number, height: number): Buffer {
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0); // SOF0 marker
  sof.writeUInt16BE(17, 2); // segment length
  sof.writeUInt8(8, 4); // precision
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof.writeUInt8(3, 9); // components
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}

test('JPEG dimensions are read from the SOF marker', () => {
  const size = readJpegSize(jpegHeader(1200, 1600));
  assert.deepEqual(size, { width: 1200, height: 1600 });
});

test('non-JPEG data is rejected', () => {
  assert.equal(readJpegSize(Buffer.from('GIF89a not a jpeg at all')), null);
  assert.equal(readJpegSize(Buffer.from([0xff, 0xd8])), null);
});

test('low resolution warning uses the short side', () => {
  assert.equal(isLowResolution(1200, 800), true);
  assert.equal(isLowResolution(1200, 900), false);
  assert.equal(isLowResolution(LOW_RES_SHORT_SIDE, LOW_RES_SHORT_SIDE), false);
});

test('protected facts are never translated', () => {
  // Work and exhibition titles, names and institutions stay in the original.
  const title = 'Осень в Петербурге';
  assert.deepEqual(translateTerm(title, 'en'), { value: title, translated: false });
  assert.deepEqual(translateTerm('Субботина Ольга', 'zh'), { value: 'Субботина Ольга', translated: false });
  assert.deepEqual(translateTerm('Санкт-Петербургская академия художеств', 'en'), {
    value: 'Санкт-Петербургская академия художеств',
    translated: false,
  });
});

test('free-text terms are translated case-insensitively', () => {
  assert.deepEqual(translateTerm('Холст, масло', 'en'), { value: 'oil on canvas', translated: true });
  assert.deepEqual(translateTerm('холст, масло', 'en'), { value: 'oil on canvas', translated: true });
  assert.deepEqual(translateTerm('Холст, масло', 'zh'), { value: '布面油画', translated: true });
});

test('without an API key the provider is the honest demo one', () => {
  const saved = process.env.DEEPL_API_KEY;
  delete process.env.DEEPL_API_KEY;
  assert.equal(translationProviderName(), 'demo');
  if (saved) process.env.DEEPL_API_KEY = saved;
});

const demoCtx: FactContext = {
  profile: {
    user_id: 'u1',
    fio_full: 'Субботина Ольга Андреевна',
    alias: 'Ольга Субботина',
    bio_source: '',
    portfolio_url: 'https://example.com/olga',
    phone: '+7 921 000-00-00',
    email: 'olga@example.com',
    language_pref: 'ru',
    bio_answers: '{}',
    updated_at: '2026-01-01',
  },
  bioAnswers: {
    themes: 'тихая повседневность, северный свет, память места',
    materials: 'холст, масло; реже — бумага, уголь',
    motivation: 'Свет меняет знакомый двор.',
    milestones: 'Манеж, Артмуза.',
    audience: 'Медленный зритель.',
  },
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
  exhibitions: [],
  education: [],
  grants: [],
  publications: [],
};

test('generated draft keeps facts as placeholders until substitution', () => {
  const { map } = buildPlaceholders(demoCtx, 'ru');
  const draft = buildProseDraft('bio', 'neutral', 'ru', map);
  assert.ok(draft.includes('{ARTIST_NAME}'), 'draft must expose placeholders to the model');
  assert.ok(!draft.includes('Субботина'), 'protected names must not be sent to the model');
  assert.ok(!draft.includes('+7 921'), 'phone must never reach the model');
  assert.ok(!draft.includes('olga@example.com'), 'e-mail must never reach the model');
});

test('EN draft contains no protected Russian facts', () => {
  const { map } = buildPlaceholders(demoCtx, 'en');
  const draft = buildProseDraft('press', 'neutral', 'en', map);
  assert.ok(draft.includes('{ALIAS}'));
  assert.ok(!draft.includes('Субботина'));
});

test('CV text lists exhibitions and education for every language', () => {
  const ctx: FactContext = {
    ...demoCtx,
    exhibitions: [
      { id: 'e1', user_id: 'u1', year: 2023, title: 'Тихая вода', venue: 'Артмуза', city: 'СПб', country: 'Россия', type: 'solo' },
    ],
    education: [{ id: 'ed1', user_id: 'u1', year: 2014, title: 'Академия художеств', place: 'СПб' }],
  };
  for (const lang of ['ru', 'en', 'zh'] as const) {
    const cv = buildCvText(ctx, lang);
    assert.ok(cv.includes('Тихая вода'), `CV (${lang}) must keep the exhibition title`);
    assert.ok(cv.includes('Академия художеств'), `CV (${lang}) must keep the institution`);
    assert.ok(cv.includes('2023'));
  }
});
