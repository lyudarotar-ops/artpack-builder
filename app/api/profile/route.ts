import { getDb, nowIso } from '@/lib/db';
import { handleError, json, readJson, requireUser } from '@/lib/http';
import type { BioAnswers, CvEntry, Exhibition } from '@/lib/types';

type Payload = {
  profile?: {
    fio_full?: string;
    alias?: string;
    bio_source?: string;
    portfolio_url?: string;
    phone?: string;
    email?: string;
    language_pref?: string;
  };
  bioAnswers?: Partial<BioAnswers>;
  education?: Partial<CvEntry>[];
  exhibitions?: Partial<Exhibition>[];
  grants?: Partial<CvEntry>[];
  publications?: Partial<CvEntry>[];
};

function cleanList<T extends Record<string, unknown>>(items: T[] | undefined, fields: string[]) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      const out: Record<string, unknown> = {};
      for (const field of fields) {
        out[field] = typeof item[field] === 'string' ? (item[field] as string).trim() : item[field] ?? '';
      }
      return out;
    })
    .filter((item) => Object.values(item).some((value) => value !== '' && value !== null && value !== undefined));
}

export async function GET() {
  try {
    const user = requireUser();
    const db = getDb();
    const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id);
    const education = db.prepare('SELECT * FROM education WHERE user_id = ? ORDER BY year DESC').all(user.id);
    const exhibitions = db.prepare('SELECT * FROM exhibitions WHERE user_id = ? ORDER BY year DESC').all(user.id);
    const grants = db.prepare('SELECT * FROM grants WHERE user_id = ? ORDER BY year DESC').all(user.id);
    const publications = db.prepare('SELECT * FROM publications WHERE user_id = ? ORDER BY year DESC').all(user.id);
    return json({ profile, education, exhibitions, grants, publications });
  } catch (err) {
    return handleError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const user = requireUser();
    const body = await readJson<Payload>(req);
    const db = getDb();
    const now = nowIso();

    const bioSource = (body.profile?.bio_source || '').slice(0, 1000);
    if ((body.profile?.bio_source || '').length > 1000) {
      return json({ error: 'BIO превышает 1000 знаков' }, { status: 400 });
    }

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE profiles SET fio_full = ?, alias = ?, bio_source = ?, portfolio_url = ?, phone = ?, email = ?,
          language_pref = ?, bio_answers = ?, updated_at = ? WHERE user_id = ?`,
      ).run(
        (body.profile?.fio_full || '').trim(),
        (body.profile?.alias || '').trim(),
        bioSource,
        (body.profile?.portfolio_url || '').trim(),
        (body.profile?.phone || '').trim(),
        (body.profile?.email || '').trim(),
        body.profile?.language_pref || 'ru',
        JSON.stringify(body.bioAnswers ?? {}),
        now,
        user.id,
      );

      db.prepare('DELETE FROM education WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM exhibitions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM grants WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM publications WHERE user_id = ?').run(user.id);

      const insEdu = db.prepare('INSERT INTO education (id, user_id, year, title, place) VALUES (?, ?, ?, ?, ?)');
      for (const item of cleanList(body.education, ['year', 'title', 'place'])) {
        insEdu.run(`edu_${Math.random().toString(36).slice(2, 12)}`, user.id, item.year || null, item.title || '', item.place || '');
      }
      const insExh = db.prepare(
        'INSERT INTO exhibitions (id, user_id, year, title, venue, city, country, type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const item of cleanList(body.exhibitions, ['year', 'title', 'venue', 'city', 'country', 'type'])) {
        insExh.run(
          `exh_${Math.random().toString(36).slice(2, 12)}`,
          user.id,
          item.year || null,
          item.title || '',
          item.venue || '',
          item.city || '',
          item.country || '',
          item.type === 'solo' ? 'solo' : 'group',
        );
      }
      const insGrant = db.prepare('INSERT INTO grants (id, user_id, year, title, place) VALUES (?, ?, ?, ?, ?)');
      for (const item of cleanList(body.grants, ['year', 'title', 'place'])) {
        insGrant.run(`grn_${Math.random().toString(36).slice(2, 12)}`, user.id, item.year || null, item.title || '', item.place || '');
      }
      const insPub = db.prepare('INSERT INTO publications (id, user_id, year, title, place) VALUES (?, ?, ?, ?, ?)');
      for (const item of cleanList(body.publications, ['year', 'title', 'place'])) {
        insPub.run(`pub_${Math.random().toString(36).slice(2, 12)}`, user.id, item.year || null, item.title || '', item.place || '');
      }
    });
    tx();
    return json({ ok: true, savedAt: now });
  } catch (err) {
    return handleError(err);
  }
}
