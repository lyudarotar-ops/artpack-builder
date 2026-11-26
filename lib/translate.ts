import { TERMS, SEGMENTS } from './corpus';
import type { Lang } from './types';

export type TranslationResult = { text: string; needsReview: boolean };

/** Translates a known free-text term via the demo dictionary (case-insensitive). */
export function translateTerm(value: string, lang: Lang): { value: string; translated: boolean } {
  const trimmed = value.trim();
  if (!trimmed || lang === 'ru') return { value, translated: true };
  const exact = TERMS[trimmed];
  if (exact) return { value: lang === 'en' ? exact.en : exact.zh, translated: true };
  // Case-insensitive fallback: "Холст, масло" must match the "холст, масло" entry.
  const lower = trimmed.toLowerCase();
  const found = Object.entries(TERMS).find(([key]) => key.toLowerCase() === lower);
  if (found) return { value: lang === 'en' ? found[1].en : found[1].zh, translated: true };
  return { value, translated: false };
}

/** Segment-level translation used by the deterministic generator. */
export function translateSegment(id: string, lang: Lang): TranslationResult {
  const segment = SEGMENTS[id];
  if (!segment) return { text: '', needsReview: true };
  return { text: lang === 'en' ? segment.en : segment.zh, needsReview: false };
}

/**
 * Free-text translation.
 * - With DEEPL_API_KEY the real API is used (protected tokens are restored afterwards).
 * - Without a key the demo provider returns the original text and flags it for manual review,
 *   which is the honest behaviour for an MVP without an external provider.
 */
export async function translateFreeText(text: string, target: Exclude<Lang, 'ru'>): Promise<TranslationResult> {
  const key = process.env.DEEPL_API_KEY;
  if (!key) {
    return { text, needsReview: true };
  }
  try {
    const endpoint = key.endsWith(':fx') ? 'https://api-free.deepl.com/v2/translate' : 'https://api.deepl.com/v2/translate';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        auth_key: key,
        text,
        source_lang: 'RU',
        target_lang: target === 'en' ? 'EN' : 'ZH',
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`DeepL HTTP ${res.status}`);
    const data = (await res.json()) as { translations?: { text: string }[] };
    const translated = data.translations?.[0]?.text;
    if (!translated) throw new Error('DeepL: empty response');
    return { text: translated, needsReview: false };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[translate] DeepL failed, falling back to demo provider:', (err as Error).message);
    return { text, needsReview: true };
  }
}

export function translationProviderName(): 'deepl' | 'demo' {
  return process.env.DEEPL_API_KEY ? 'deepl' : 'demo';
}
