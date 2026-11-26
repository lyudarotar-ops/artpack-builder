import { getDb } from '@/lib/db';
import { getUILang, t } from '@/lib/i18n-server';
import { requireUser } from '@/lib/http';
import { ProfileForm, type ProfileInitial } from '@/components/ProfileForm';
import type { BioAnswers, CvEntry, Exhibition, Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default function ProfilePage() {
  const user = requireUser();
  const lang = getUILang();
  const db = getDb();
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id) as Profile | undefined;
  let bioAnswers: BioAnswers = { themes: '', materials: '', motivation: '', milestones: '', audience: '' };
  try {
    bioAnswers = { ...bioAnswers, ...JSON.parse(profile?.bio_answers || '{}') };
  } catch {
    /* ignore */
  }
  const education = db.prepare('SELECT * FROM education WHERE user_id = ? ORDER BY year DESC').all(user.id) as CvEntry[];
  const exhibitions = db.prepare('SELECT * FROM exhibitions WHERE user_id = ? ORDER BY year DESC').all(user.id) as Exhibition[];
  const grants = db.prepare('SELECT * FROM grants WHERE user_id = ? ORDER BY year DESC').all(user.id) as CvEntry[];
  const publications = db.prepare('SELECT * FROM publications WHERE user_id = ? ORDER BY year DESC').all(user.id) as CvEntry[];

  const initial: ProfileInitial = {
    profile: {
      fio_full: profile?.fio_full || '',
      alias: profile?.alias || '',
      bio_source: profile?.bio_source || '',
      portfolio_url: profile?.portfolio_url || '',
      phone: profile?.phone || '',
      email: profile?.email || user.email,
    },
    bioAnswers,
    education: education.map((e) => ({ year: e.year ? String(e.year) : '', title: e.title, place: e.place })),
    exhibitions: exhibitions.map((e) => ({
      year: e.year ? String(e.year) : '',
      title: e.title,
      place: '',
      venue: e.venue,
      city: e.city,
      country: e.country,
      type: e.type,
    })),
    grants: grants.map((e) => ({ year: e.year ? String(e.year) : '', title: e.title, place: e.place })),
    publications: publications.map((e) => ({ year: e.year ? String(e.year) : '', title: e.title, place: e.place })),
  };

  const labels: Record<string, string> = {
    title: t(lang, 'profile.title'),
    autosave: t(lang, 'profile.autosave'),
    offline: t(lang, 'profile.offline'),
    save: t(lang, 'common.save'),
    saving: t(lang, 'common.saving'),
    saved: t(lang, 'common.saved'),
    error: t(lang, 'common.error'),
    basic: t(lang, 'profile.title'),
    fio: t(lang, 'profile.fio'),
    alias: t(lang, 'profile.alias'),
    email: t(lang, 'profile.email'),
    phone: t(lang, 'profile.phone'),
    portfolio: t(lang, 'profile.portfolio'),
    bio: t(lang, 'profile.bio'),
    counter: t(lang, 'profile.bio.counter'),
    bioOverflow: t(lang, 'profile.bio.overflow'),
    answersTitle: t(lang, 'profile.answers.title'),
    themes: t(lang, 'profile.answers.themes'),
    materials: t(lang, 'profile.answers.materials'),
    motivation: t(lang, 'profile.answers.motivation'),
    milestones: t(lang, 'profile.answers.milestones'),
    audience: t(lang, 'profile.answers.audience'),
    eduTitle: t(lang, 'profile.edu.title'),
    exhTitle: t(lang, 'profile.exh.title'),
    grantsTitle: t(lang, 'profile.grants.title'),
    pubsTitle: t(lang, 'profile.pubs.title'),
    year: t(lang, 'profile.year'),
    name: t(lang, 'profile.name'),
    place: t(lang, 'profile.place'),
    venue: t(lang, 'profile.venue'),
    city: t(lang, 'profile.city'),
    country: t(lang, 'profile.country'),
    type: t(lang, 'profile.type'),
    solo: t(lang, 'profile.type.solo'),
    group: t(lang, 'profile.type.group'),
    add: t(lang, 'common.add'),
    delete: t(lang, 'common.delete'),
  };

  return (
    <div className="container container-form">
      <ProfileForm initial={initial} labels={labels} />
    </div>
  );
}
