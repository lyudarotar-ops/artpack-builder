import type { Lang } from './types';

export type Segment = {
  id: string;
  ru: string;
  en: string;
  zh: string;
  /** Segment is skipped when any of these tokens resolves to an empty value. */
  requires?: string[];
};

export const SEGMENTS: Record<string, Segment> = {
  'bio.open': {
    id: 'bio.open',
    ru: '{ARTIST_NAME} — художник, чья практика посвящена темам: {THEMES}.',
    en: '{ARTIST_NAME} is an artist whose practice is dedicated to the themes: {THEMES}.',
    zh: '{ARTIST_NAME} 是一位艺术家，其创作主题为：{THEMES}。',
    requires: ['ARTIST_NAME', 'THEMES'],
  },
  'bio.open.formal': {
    id: 'bio.open.formal',
    ru: '{ARTIST_NAME} — художник, работающий в области живописи и графики; практика посвящена темам: {THEMES}.',
    en: '{ARTIST_NAME} is an artist working in painting and drawing; the practice is dedicated to the themes: {THEMES}.',
    zh: '{ARTIST_NAME} 是从事绘画与素描创作的艺术家，实践主题为：{THEMES}。',
    requires: ['ARTIST_NAME', 'THEMES'],
  },
  'bio.materials': {
    id: 'bio.materials',
    ru: 'В работе использует {MATERIALS}.',
    en: 'The artist works with {MATERIALS}.',
    zh: '创作媒介为 {MATERIALS}。',
    requires: ['MATERIALS'],
  },
  'bio.method': {
    id: 'bio.method',
    ru: 'Метод — медленное всматривание: художник возвращается к одному мотиву, пока не проявится его свет.',
    en: 'The method is slow looking: the artist returns to a single motif until its light emerges.',
    zh: '方法是缓慢的凝视：艺术家反复回到同一母题，直到光线显现。',
  },
  'bio.edu': {
    id: 'bio.edu',
    ru: 'Образование: {EDU_1}.',
    en: 'Education: {EDU_1}.',
    zh: '教育背景：{EDU_1}。',
    requires: ['EDU_1'],
  },
  'bio.exh': {
    id: 'bio.exh',
    ru: 'Среди выставок — {EXH_1_TITLE} ({EXH_1_VENUE}, {EXH_1_YEAR}) и {EXH_2_TITLE} ({EXH_2_VENUE}, {EXH_2_YEAR}).',
    en: 'Selected exhibitions include {EXH_1_TITLE} ({EXH_1_VENUE}, {EXH_1_YEAR}) and {EXH_2_TITLE} ({EXH_2_VENUE}, {EXH_2_YEAR}).',
    zh: '重要展览包括 {EXH_1_TITLE}（{EXH_1_VENUE}，{EXH_1_YEAR}）与 {EXH_2_TITLE}（{EXH_2_VENUE}，{EXH_2_YEAR}）。',
    requires: ['EXH_1_TITLE', 'EXH_2_TITLE'],
  },
  'bio.solo': {
    id: 'bio.solo',
    ru: '{SOLO_YEAR} — персональный проект {SOLO_TITLE}, {SOLO_VENUE}.',
    en: '{SOLO_YEAR} — solo project {SOLO_TITLE}, {SOLO_VENUE}.',
    zh: '{SOLO_YEAR} 年个展项目 {SOLO_TITLE}，{SOLO_VENUE}。',
    requires: ['SOLO_TITLE'],
  },
  'bio.collections': {
    id: 'bio.collections',
    ru: 'Работы находятся в частных собраниях и галерейных коллекциях.',
    en: 'Works are held in private collections and gallery holdings.',
    zh: '作品被私人及画廊收藏。',
  },
  'bio.portfolio': {
    id: 'bio.portfolio',
    ru: 'Портфолио: {PORTFOLIO}.',
    en: 'Portfolio: {PORTFOLIO}.',
    zh: '作品集：{PORTFOLIO}。',
    requires: ['PORTFOLIO'],
  },
  'bio.livelier': {
    id: 'bio.livelier',
    ru: 'Свет здесь — почти персонаж: он меняется, пока смотришь.',
    en: 'Light here is almost a character: it changes while you look.',
    zh: '光线几乎是作品中的角色：它在观看时不断变化。',
  },

  'st.open': {
    id: 'st.open',
    ru: 'В своих работах я исследую темы: {THEMES}.',
    en: 'In my works I explore the themes: {THEMES}.',
    zh: '我在作品中探索以下主题：{THEMES}。',
    requires: ['THEMES'],
  },
  'st.material': {
    id: 'st.material',
    ru: 'Материал для меня — {MATERIALS}: он задаёт темп и плотность изображения.',
    en: 'For me the material is {MATERIALS}: it sets the tempo and density of the image.',
    zh: '材料对我而言是 {MATERIALS}：它决定了画面的节奏与密度。',
    requires: ['MATERIALS'],
  },
  'st.motivation': {
    id: 'st.motivation',
    ru: '{MOTIVATION}',
    en: '{MOTIVATION}',
    zh: '{MOTIVATION}',
    requires: ['MOTIVATION'],
  },
  'st.series': {
    id: 'st.series',
    ru: 'Я работаю сериями: каждая серия — попытка удержать одно состояние света или места.',
    en: 'I work in series: each series is an attempt to hold a single state of light or place.',
    zh: '我以系列方式创作：每个系列都试图留住一种光或场所的状态。',
  },
  'st.audience': {
    id: 'st.audience',
    ru: 'Меня интересует зритель, который готов смотреть медленно: {AUDIENCE}.',
    en: 'I am interested in a viewer ready to look slowly: {AUDIENCE}.',
    zh: '我关注愿意慢慢观看的观众：{AUDIENCE}。',
    requires: ['AUDIENCE'],
  },
  'st.milestones': {
    id: 'st.milestones',
    ru: 'Ключевые события практики: {MILESTONES}.',
    en: 'Key milestones of the practice: {MILESTONES}.',
    zh: '实践中的重要节点：{MILESTONES}。',
    requires: ['MILESTONES'],
  },

  'pr.open': {
    id: 'pr.open',
    ru: '{ALIAS} представляет выставочный пакет, собранный в ArtPack Builder.',
    en: '{ALIAS} presents an exhibition pack assembled in ArtPack Builder.',
    zh: '{ALIAS} 推出由 ArtPack Builder 生成的展览资料包。',
    requires: ['ALIAS'],
  },
  'pr.focus': {
    id: 'pr.focus',
    ru: 'В фокусе — темы: {THEMES}.',
    en: 'The focus is on the themes: {THEMES}.',
    zh: '重点主题：{THEMES}。',
    requires: ['THEMES'],
  },
  'pr.method': {
    id: 'pr.method',
    ru: 'Практика художника опирается на {MATERIALS}.',
    en: 'The practice relies on {MATERIALS}.',
    zh: '创作依托 {MATERIALS}。',
    requires: ['MATERIALS'],
  },
  'pr.solo': {
    id: 'pr.solo',
    ru: 'Среди последних проектов — {SOLO_TITLE} ({SOLO_YEAR}, {SOLO_VENUE}).',
    en: 'Recent projects include {SOLO_TITLE} ({SOLO_YEAR}, {SOLO_VENUE}).',
    zh: '近期项目包括 {SOLO_TITLE}（{SOLO_YEAR}，{SOLO_VENUE}）。',
    requires: ['SOLO_TITLE'],
  },
  'pr.contacts': {
    id: 'pr.contacts',
    ru: 'Контакты для прессы: {EMAIL}, {PHONE}.',
    en: 'Press contacts: {EMAIL}, {PHONE}.',
    zh: '媒体联系：{EMAIL}，{PHONE}。',
    requires: ['EMAIL'],
  },

  'wd.main': {
    id: 'wd.main',
    ru: '{WORK_TITLE_i} ({WORK_YEAR_i}) — {WORK_MEDIUM_i}, {WORK_SIZE_i}.',
    en: '{WORK_TITLE_i} ({WORK_YEAR_i}) — {WORK_MEDIUM_i}, {WORK_SIZE_i}.',
    zh: '{WORK_TITLE_i}（{WORK_YEAR_i}）—— {WORK_MEDIUM_i}，{WORK_SIZE_i}。',
    requires: ['WORK_TITLE_i'],
  },
  'wd.collection': {
    id: 'wd.collection',
    ru: 'Коллекция: {WORK_COLLECTION_i}.',
    en: 'Collection: {WORK_COLLECTION_i}.',
    zh: '收藏：{WORK_COLLECTION_i}。',
    requires: ['WORK_COLLECTION_i'],
  },
  'wd.note': {
    id: 'wd.note',
    ru: 'Работа продолжает серию наблюдений: {THEMES}.',
    en: 'The work continues the series of observations: {THEMES}.',
    zh: '该作品延续了以下观察系列：{THEMES}。',
    requires: ['THEMES'],
  },
  'wd.price': {
    id: 'wd.price',
    ru: '{WORK_PRICE_i}',
    en: '{WORK_PRICE_i}',
    zh: '{WORK_PRICE_i}',
    requires: ['WORK_PRICE_i'],
  },

  'rider.line1': {
    id: 'rider.line1',
    ru: 'Монтаж: работы предоставляются готовыми к подвесу; требуется уровень и крепёж под 8–12 кг.',
    en: 'Installation: works are delivered ready to hang; a spirit level and 8–12 kg fixings are required.',
    zh: '布展：作品已可直接悬挂；需水平仪及承重 8–12 公斤的固定件。',
  },
  'rider.line2': {
    id: 'rider.line2',
    ru: 'Освещение: рассеянный свет 3000–3500 K, без прямого попадания на поверхность.',
    en: 'Lighting: diffused light at 3000–3500 K, no direct light on the surface.',
    zh: '照明：3000–3500 K 漫射光，避免直射画面。',
  },
  'rider.line3': {
    id: 'rider.line3',
    ru: 'Климат: 18–22 °C, влажность 45–55%, без резких перепадов.',
    en: 'Climate: 18–22 °C, humidity 45–55%, no sharp fluctuations.',
    zh: '环境：18–22 °C，湿度 45–55%，避免剧烈变化。',
  },
  'rider.line4': {
    id: 'rider.line4',
    ru: 'Страховка: на период экспонирования и транспортировки.',
    en: 'Insurance: for the exhibition and transportation period.',
    zh: '保险：覆盖展出与运输期间。',
  },
  'rider.line5': {
    id: 'rider.line5',
    ru: 'Контакты: {EMAIL}, {PHONE}.',
    en: 'Contacts: {EMAIL}, {PHONE}.',
    zh: '联系：{EMAIL}，{PHONE}。',
    requires: ['EMAIL'],
  },
};

export const HEADINGS: Record<string, Record<Lang, string>> = {
  bio: { ru: 'BIO', en: 'BIO', zh: 'BIO' },
  statement: { ru: 'ARTIST STATEMENT', en: 'ARTIST STATEMENT', zh: '艺术家自述' },
  cv: { ru: 'CV', en: 'CV', zh: 'CV' },
  press: { ru: 'ПРЕСС-РЕЛИЗ', en: 'PRESS RELEASE', zh: '新闻稿' },
  technical_rider: { ru: 'ТЕХНИЧЕСКИЙ РАЙДЕР', en: 'TECHNICAL RIDER', zh: '技术清单' },
  work_desc: { ru: 'РАБОТЫ', en: 'WORKS', zh: '作品' },
  education: { ru: 'ОБРАЗОВАНИЕ', en: 'EDUCATION', zh: '教育' },
  exhibitions: { ru: 'ВЫСТАВКИ', en: 'EXHIBITIONS', zh: '展览' },
  grants: { ru: 'ГРАНТЫ И РЕЗИДЕНЦИИ', en: 'GRANTS AND RESIDENCIES', zh: '资助与驻留' },
  publications: { ru: 'ПУБЛИКАЦИИ', en: 'PUBLICATIONS', zh: '出版物' },
  solo: { ru: 'персональная', en: 'solo', zh: '个展' },
  group: { ru: 'групповая', en: 'group', zh: '群展' },
};

/** Values of free-text fields are translated through this dictionary (mock provider). */
export const TERMS: Record<string, { en: string; zh: string }> = {
  'тихая повседневность, северный свет, память места': {
    en: 'quiet everyday life, northern light, the memory of place',
    zh: '安静的日常、北方的光、场所的记忆',
  },
  'холст, масло; реже — бумага, уголь': {
    en: 'oil on canvas; occasionally paper and charcoal',
    zh: '布面油画，偶尔使用纸本与炭笔',
  },
  'холст, масло': { en: 'oil on canvas', zh: '布面油画' },
  'бумага, уголь': { en: 'charcoal on paper', zh: '纸本炭笔' },
  'Меня интересует, как свет меняет знакомый двор или окно, и как живопись может удержать это почти незаметное изменение.': {
    en: 'I am interested in how light changes a familiar courtyard or window, and how painting can hold that almost imperceptible shift.',
    zh: '我关注光线如何改变熟悉的庭院或窗户，以及绘画如何留住这种几乎察觉不到的变化。',
  },
  'Участие в выставке «Осень в Петербурге» в Манеже и персональный проект «Тихая вода» в галерее «Артмуза».': {
    en: 'Participation in the exhibition «Осень в Петербурге» at Manege and the solo project «Тихая вода» at Artmuza gallery.',
    zh: '参加马涅日展览中心举办的 «Осень в Петербурге» 展览，以及在 «Артмуза» 画廊举办的 «Тихая вода» 个展项目。',
  },
  'Зритель, который готов остановиться и смотреть медленно; коллекционеры, собирающие петербургскую школу.': {
    en: 'A viewer ready to stop and look slowly; collectors of the St Petersburg school.',
    zh: '愿意停下慢慢观看的观众，以及收藏圣彼得堡画派的藏家。',
  },
  'Частное собрание, Санкт-Петербург': {
    en: 'Private collection, St Petersburg',
    zh: '私人收藏，圣彼得堡',
  },
  'Частное собрание, Москва': {
    en: 'Private collection, Moscow',
    zh: '私人收藏，莫斯科',
  },
  'Собрание галереи «Артмуза»': {
    en: 'Artmuza gallery collection',
    zh: '«Артмуза» 画廊收藏',
  },
};
