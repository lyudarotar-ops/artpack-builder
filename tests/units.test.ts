import assert from 'node:assert/strict';
import test from 'node:test';
import { cmToInch, formatCaption, formatPrice, formatSize } from '../lib/units';

test('cm → inches is rounded to one decimal', () => {
  assert.equal(cmToInch(60), 23.6);
  assert.equal(cmToInch(80), 31.5);
  assert.equal(cmToInch(2.54), 1);
});

test('RU sizes keep cm, EN/ZH print converted inches only', () => {
  assert.equal(formatSize(60, 80, 'ru'), '60×80 см');
  assert.equal(formatSize(60, 80, 'en'), '23.6×31.5 in');
  assert.equal(formatSize(60, 80, 'zh'), '23.6×31.5 英寸');
  // The original centimetre value must not be duplicated in the converted output.
  assert.ok(!formatSize(60, 80, 'en').includes('60'));
  assert.ok(!formatSize(60, 80, 'zh').includes('80 см'));
});

test('empty dimensions produce an empty string, not "undefined"', () => {
  assert.equal(formatSize(null, 80, 'en'), '');
  assert.equal(formatSize(60, null, 'ru'), '');
});

test('prices convert per market without duplicating the rouble value', () => {
  // Intl.NumberFormat('ru-RU') uses a non-breaking space as the thousands separator.
  assert.equal(formatPrice({ price: 45000, currency: 'RUB', onRequest: false }, 'ru'), '45\u00a0000 ₽');
  assert.equal(formatPrice({ price: 45000, currency: 'RUB', onRequest: false }, 'en'), '$495');
  assert.equal(formatPrice({ price: 45000, currency: 'RUB', onRequest: false }, 'zh'), '¥3,555');
  assert.ok(!formatPrice({ price: 45000, currency: 'RUB', onRequest: false }, 'en').includes('45'));
});

test('"price on request" is localised and wins over a numeric price', () => {
  assert.equal(formatPrice({ price: 45000, currency: 'RUB', onRequest: true }, 'ru'), 'Цена по запросу');
  assert.equal(formatPrice({ price: 45000, currency: 'RUB', onRequest: true }, 'en'), 'Price on request');
  assert.equal(formatPrice({ price: 45000, currency: 'RUB', onRequest: true }, 'zh'), '价格洽询');
});

test('missing price prints nothing', () => {
  assert.equal(formatPrice({ price: null, currency: 'RUB', onRequest: false }, 'ru'), '');
});

test('caption follows the reference format from the spec', () => {
  const caption = formatCaption(
    'Субботина Ольга',
    { title: 'Зима', year: 2022, medium: 'Холст, масло', width_cm: 60, height_cm: 80 },
    'ru',
  );
  assert.equal(caption, 'Субботина Ольга. Зима. 2022. Холст, масло. 60×80 см');
});

test('caption skips empty optional parts', () => {
  const caption = formatCaption(
    'Ольга Субботина',
    { title: 'Зима', year: null, medium: '', width_cm: 60, height_cm: 80 },
    'en',
  );
  assert.equal(caption, 'Ольга Субботина. Зима. 23.6×31.5 in');
});
