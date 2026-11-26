export type Lang = 'ru' | 'en' | 'zh';

export type User = {
  id: string;
  email: string;
  subscription_status: 'trial' | 'active' | 'cancelled' | 'expired';
  subscription_until: string | null;
  storage_used: number;
  locale: string;
  created_at: string;
};

export type Profile = {
  user_id: string;
  fio_full: string;
  alias: string;
  bio_source: string;
  portfolio_url: string;
  phone: string;
  email: string;
  language_pref: string;
  bio_answers: string;
  updated_at: string;
};

export type BioAnswers = {
  themes: string;
  materials: string;
  motivation: string;
  milestones: string;
  audience: string;
};

export type Work = {
  id: string;
  user_id: string;
  title: string;
  year: number | null;
  medium: string;
  width_cm: number | null;
  height_cm: number | null;
  price: number | null;
  price_currency: string;
  price_on_request: number;
  collection: string;
  image_id: string | null;
  sort_order: number;
};

export type ImageRow = {
  id: string;
  user_id: string;
  filename: string;
  mime: string;
  width: number;
  height: number;
  size: number;
  path: string;
  created_at: string;
};

export type Exhibition = {
  id: string;
  user_id: string;
  year: number | null;
  title: string;
  venue: string;
  city: string;
  country: string;
  type: 'solo' | 'group';
};

export type CvEntry = {
  id: string;
  user_id: string;
  year: number | null;
  title: string;
  place: string;
};

export type Pack = {
  id: string;
  user_id: string;
  languages: string;
  pdf_mode: 'single' | 'split';
  status: 'draft' | 'facts_pending' | 'queued' | 'running' | 'texts_ready' | 'ready' | 'failed' | 'blocked';
  stage: string;
  progress: number;
  error: string | null;
  generated_at: string | null;
  trial_flag: number;
  facts_confirmed_at: string | null;
  created_at: string;
};

export type DocType = 'bio' | 'statement' | 'cv' | 'press' | 'technical_rider' | 'work_desc';

export type DocText = {
  id: string;
  pack_id: string;
  type: DocType;
  lang: Lang;
  content: string;
  edited_by_user: number;
  regeneration_style: string;
  needs_review: number;
};

export type FactLock = {
  id: string;
  pack_id: string;
  entity_ref: string;
  field: string;
  value_original: string;
  protected: number;
  confirmed_at: string | null;
};
