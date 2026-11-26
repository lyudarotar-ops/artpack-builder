export type Lang = 'ru' | 'en' | 'zh';

/** Demo FX rates: the MVP stores prices in RUB and converts for EN/ZH output. */
export const FX = {
  USD_PER_RUB: 0.011,
  CNY_PER_RUB: 0.079,
} as const;

export function cmToInch(cm: number): number {
  return Math.round((cm / 2.54) * 10) / 10;
}

export function formatDimension(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

/** RU: "60×80 см"; EN: "23.6×31.5 in"; ZH: "23.6×31.5 英寸" — original cm is never duplicated. */
export function formatSize(widthCm: number | null, heightCm: number | null, lang: Lang): string {
  if (!widthCm || !heightCm) return '';
  if (lang === 'ru') {
    return `${formatDimension(widthCm)}×${formatDimension(heightCm)} см`;
  }
  const unit = lang === 'zh' ? '英寸' : 'in';
  return `${cmToInch(widthCm)}×${cmToInch(heightCm)} ${unit}`;
}

export type PriceInput = {
  price: number | null;
  currency: string;
  onRequest: boolean;
};

/** Converts a RUB price into the target market currency (only converted value is printed). */
export function formatPrice(input: PriceInput, lang: Lang): string {
  if (input.onRequest) {
    if (lang === 'en') return 'Price on request';
    if (lang === 'zh') return '价格洽询';
    return 'Цена по запросу';
  }
  if (input.price === null || input.price === undefined || Number.isNaN(input.price)) return '';
  const rub = input.currency === 'RUB' ? input.price : input.price;
  if (lang === 'ru') {
    return `${new Intl.NumberFormat('ru-RU').format(Math.round(rub))} ₽`;
  }
  if (lang === 'en') {
    const usd = rub * FX.USD_PER_RUB;
    return `$${new Intl.NumberFormat('en-US').format(Math.round(usd))}`;
  }
  const cny = rub * FX.CNY_PER_RUB;
  return `¥${new Intl.NumberFormat('zh-CN').format(Math.round(cny))}`;
}

export function formatCaption(
  artistName: string,
  work: { title: string; year: number | null; medium: string; width_cm: number | null; height_cm: number | null },
  lang: Lang,
): string {
  const parts = [artistName, work.title, work.year ? String(work.year) : '', work.medium, formatSize(work.width_cm, work.height_cm, lang)];
  return parts.filter(Boolean).join('. ');
}
