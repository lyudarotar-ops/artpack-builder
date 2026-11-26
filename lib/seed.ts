import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { hashPassword } from './crypto';
import { newId, nowIso, dataDir } from './db';

/** Deterministic pseudo-random generator so seed images are stable. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Paints an abstract "artwork" into an RGBA buffer.
 * Used only for demo seed data (no external assets required).
 */
function paintAbstract(width: number, height: number, palette: string[], seed: number) {
  const rand = rng(seed);
  const px = new Uint8Array(width * height * 4);
  const bg = palette[0];
  const parse = (hex: string) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const bgRgb = parse(bg);
  for (let y = 0; y < height; y++) {
    const t = y / height;
    const r = Math.round(bgRgb[0] * (1 - t * 0.18));
    const g = Math.round(bgRgb[1] * (1 - t * 0.18));
    const b = Math.round(bgRgb[2] * (1 - t * 0.18));
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const grain = (rand() - 0.5) * 10;
      px[i] = Math.max(0, Math.min(255, r + grain));
      px[i + 1] = Math.max(0, Math.min(255, g + grain));
      px[i + 2] = Math.max(0, Math.min(255, b + grain));
      px[i + 3] = 255;
    }
  }
  const blend = (x: number, y: number, rgb: number[], alpha: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    px[i] = Math.round(px[i] * (1 - alpha) + rgb[0] * alpha);
    px[i + 1] = Math.round(px[i + 1] * (1 - alpha) + rgb[1] * alpha);
    px[i + 2] = Math.round(px[i + 2] * (1 - alpha) + rgb[2] * alpha);
  };
  // Broad translucent shapes, like layered paint.
  for (let s = 1; s < palette.length; s++) {
    const rgb = parse(palette[s]);
    const shapes = 2 + Math.floor(rand() * 3);
    for (let k = 0; k < shapes; k++) {
      const cx = rand() * width;
      const cy = rand() * height;
      const rx = (0.18 + rand() * 0.4) * width;
      const ry = (0.12 + rand() * 0.4) * height;
      const alpha = 0.28 + rand() * 0.3;
      for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(height, cy + ry); y++) {
        for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(width, cx + rx); x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
          if (d <= 1) blend(x, y, rgb, alpha * (1 - d * 0.55));
        }
      }
    }
  }
  // A horizon-like band to make compositions feel intentional.
  const bandY = Math.floor(height * (0.55 + rand() * 0.15));
  const bandRgb = parse(palette[palette.length - 1]);
  for (let y = bandY; y < Math.min(height, bandY + Math.floor(height * 0.05)); y++) {
    for (let x = 0; x < width; x++) blend(x, y, bandRgb, 0.18);
  }
  return px;
}

function writeSeedImage(file: string, width: number, height: number, palette: string[], seed: number) {
  // Lazy require keeps `jpeg-js` out of the runtime bundle.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const jpeg = require('jpeg-js');
  const data = paintAbstract(width, height, palette, seed);
  const encoded = jpeg.encode({ data, width, height }, 82);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, encoded.data);
  return encoded.data.length;
}

export function ensureSeed(db: Database.Database) {
  const row = db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number };
  if (row.c > 0) return;

  const now = nowIso();
  const userId = 'usr_olga';
  const profileId = userId;
  const insertUser = db.prepare(
    `INSERT INTO users (id, email, password_hash, consent_at, subscription_status, storage_used, locale, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertProfile = db.prepare(
    `INSERT INTO profiles (user_id, fio_full, alias, bio_source, portfolio_url, phone, email, language_pref, bio_answers, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const bioAnswers = {
    themes: 'тихая повседневность, северный свет, память места',
    materials: 'холст, масло; реже — бумага, уголь',
    motivation: 'Меня интересует, как свет меняет знакомый двор или окно, и как живопись может удержать это почти незаметное изменение.',
    milestones: 'Участие в выставке «Осень в Петербурге» в Манеже и персональный проект «Тихая вода» в галерее «Артмуза».',
    audience: 'Зритель, который готов остановиться и смотреть медленно; коллекционеры, собирающие петербургскую школу.',
  };

  const bioSource =
    'Ольга Субботина — петербургский живописец. Работает с масляной живописью, реже с графикой. ' +
    'Темы — тихая повседневность, северный свет, память места. Окончила Санкт-Петербургскую академию художеств ' +
    'имени Ильи Репина. Участница групповых выставок в Манеже и галерее «Борей», автор персонального проекта ' +
    '«Тихая вода» (галерея «Артмуза», 2023). Работы находятся в частных собраниях в России и Германии.';

  const tx = db.transaction(() => {
    insertUser.run(userId, 'demo@artpack.ru', hashPassword('demo1234'), now, 'trial', 0, 'ru', now);
    insertProfile.run(
      profileId,
      'Субботина Ольга Андреевна',
      'Ольга Субботина',
      bioSource,
      'https://example.com/olga-subotina',
      '+7 921 000-00-00',
      'olga@example.com',
      'ru',
      JSON.stringify(bioAnswers),
      now,
    );

    const edu = db.prepare(
      'INSERT INTO education (id, user_id, year, title, place) VALUES (?, ?, ?, ?, ?)',
    );
    edu.run(newId('edu'), userId, 2014, 'Санкт-Петербургская академия художеств имени Ильи Репина, живопись', 'Санкт-Петербург, Россия');
    edu.run(newId('edu'), userId, 2018, 'Магистратура, история искусства', 'Санкт-Петербургский государственный университет');

    const exh = db.prepare(
      'INSERT INTO exhibitions (id, user_id, year, title, venue, city, country, type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    exh.run(newId('exh'), userId, 2023, 'Тихая вода', 'Галерея «Артмуза»', 'Санкт-Петербург', 'Россия', 'solo');
    exh.run(newId('exh'), userId, 2022, 'Осень в Петербурге', 'ЦВЗ «Манеж»', 'Санкт-Петербург', 'Россия', 'group');
    exh.run(newId('exh'), userId, 2021, 'Северный свет', 'Галерея «Борей»', 'Санкт-Петербург', 'Россия', 'group');

    const grant = db.prepare('INSERT INTO grants (id, user_id, year, title, place) VALUES (?, ?, ?, ?, ?)');
    grant.run(newId('grn'), userId, 2022, 'Грант на проект «Тихая вода»', 'Фонд PRO ARTE');

    const pub = db.prepare('INSERT INTO publications (id, user_id, year, title, place) VALUES (?, ?, ?, ?, ?)');
    pub.run(newId('pub'), userId, 2023, 'Каталог «Молодая живопись Петербурга»', 'Санкт-Петербург');

    const palettes = [
      ['#e8e2d6', '#8fa3ad', '#3f5560', '#c9a227'],
      ['#efe7db', '#b7c2b0', '#5c6b58', '#a8552f'],
      ['#e9e4dc', '#9aa7b8', '#2f3d52', '#d9c7a7'],
      ['#f0e9df', '#c7b299', '#6b5a45', '#8a3b2e'],
      ['#eae6df', '#a8b5a2', '#4d5b4a', '#d4a373'],
    ];
    const works = [
      { title: 'Зима', year: 2022, w: 60, h: 80, price: 45000, collection: 'Частное собрание, Санкт-Петербург' },
      { title: 'Тихий двор', year: 2023, w: 70, h: 90, price: 60000, collection: 'Частное собрание, Москва' },
      { title: 'Северный ветер', year: 2021, w: 50, h: 70, price: 38000, collection: '' },
      { title: 'Окно на канал', year: 2023, w: 80, h: 100, price: 75000, collection: 'Собрание галереи «Артмуза»' },
      { title: 'Память о лете', year: 2022, w: 60, h: 60, price: 40000, collection: '' },
    ];

    const insertImage = db.prepare(
      'INSERT INTO images (id, user_id, filename, mime, width, height, size, path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const insertWork = db.prepare(
      `INSERT INTO works (id, user_id, title, year, medium, width_cm, height_cm, price, price_currency, price_on_request, collection, image_id, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    let storage = 0;
    works.forEach((w, i) => {
      const imageId = newId('img');
      const filename = `seed-${i + 1}.jpg`;
      const filePath = dataDir('uploads', filename);
      const size = writeSeedImage(filePath, 900, 1200, palettes[i], 1000 + i * 77);
      storage += size;
      insertImage.run(imageId, userId, filename, 'image/jpeg', 900, 1200, size, filePath, now);
      insertWork.run(
        newId('wrk'), userId, w.title, w.year, 'Холст, масло', w.w, w.h, w.price, 'RUB', 0, w.collection, imageId, i,
      );
    });

    db.prepare('UPDATE users SET storage_used = ? WHERE id = ?').run(storage, userId);
  });

  tx();
  // eslint-disable-next-line no-console
  console.log('[seed] demo user created: demo@artpack.ru / demo1234');
}
