# Архитектура ArtPack Builder

## 1. Общая схема

```
Браузер (Next.js App Router, RU/EN/ZH)
   │  формы, редактор, polling статуса сборки
   ▼
Route handlers  app/api/**            ← единственная точка входа для клиента
   │  auth-guard (lib/http.requireUser), rate-limit, JSON
   ▼
Домен lib/**
   ├─ facts.ts        FactLock, плейсхолдеры, подстановка, diff-сверка
   ├─ generation.ts   детерминированные черновики BIO/Statement/CV/rider/описаний
   ├─ llm.ts          выбор провайдера: GigaChat → OpenAI → demo
   ├─ gigachat.ts     OAuth, кэш токена, очередь, TLS с сертификатом Минцифры
   ├─ translate.ts    перевод незащищённых полей, термины, единицы
   ├─ units.ts        см→in, валюта, формат подписи
   ├─ pdf.ts          вёрстка ArtPack (single/split, CJK, водяной знак)
   ├─ jobs.ts         фоновые этапы генерации и сборки
   └─ db.ts, seed.ts  SQLite-схема, демо-данные
   ▼
data/artpack.db, data/uploads, data/packs
```

Один процесс Node.js: страницы и API живут вместе. Клиент не обращается к БД и не видит ключей.

## 2. Структура репозитория

| Путь | Содержимое |
|---|---|
| `app/(app)/*` | кабинет, профиль, работы, сборка, редактор, результат, биллинг |
| `app/login`, `app/page.tsx` | вход и лендинг |
| `app/api/**` | route handlers (см. `docs/API.md`) |
| `components/**` | клиентские формы и интерактив |
| `lib/**` | доменная логика, БД, PDF, LLM, перевод |
| `assets/fonts` | Source Serif 4, Noto Sans, Noto Sans SC |
| `certs/` | корневой сертификат НУЦ Минцифры |
| `data/` | SQLite, загрузки, собранные PDF (в git не входит) |
| `tests/` | unit-тесты (`tsx --test`) |
| `scripts/` | диагностика и проверки PDF |

## 3. Пользовательский путь и данные

1. **S2 вход/регистрация** → `users` + `sessions`, cookie сессии, `consent_at` обязателен.
2. **S4 профиль** → `profiles` (включая `bio_answers` JSON), `education`, `exhibitions`,
   `grants`, `publications`. Черновик дублируется в `localStorage`, есть офлайн-состояние.
3. **S5 работы** → `works` + `images`; JPEG проверяется по SOF-маркеру, лимиты 10 МБ/файл,
   25 работ, 100 МБ на аккаунт; низкое разрешение — предупреждение, не блок.
4. **S6 сборка** → `packs` (`languages` JSON, `pdf_mode`, `trial_flag`).
5. **S7 факты** → `GET /api/packs/:id/texts` показывает сводку; `POST /confirm-facts`
   пишет `facts_confirmed_at`. Без него `runBuild()` и `runGeneration()` ставят `blocked`.
6. **S8 редактор** → `doc_texts`; ручная правка ставит `edited_by_user = 1`, перегенерация
   блока её не перезаписывает (SQL `WHERE edited_by_user = 0`, API отвечает 409).
7. **S9 прогресс** → `packs.status/stage/progress`; клиент опрашивает `GET /api/packs/:id`.
8. **S10 результат** → `pack_files`, скачивание `/api/packs/:id/pdf`, email-ссылка `/download/:token`.

## 4. Конечный автомат пакета

```
draft → facts_pending → (confirm-facts) → queued/running
running → texts_ready → running (layout) → ready
running → failed  (ошибка генерации/вёрстки, доступен повтор)
running → blocked (факты не подтверждены или diff-сверка нашла расхождение)
```

`stage`: `created → facts → texts → translation → layout → done | error`.
Прогресс — число 0–100. Состояние хранится в БД, поэтому переживает перезагрузку страницы.

## 5. Защита фактов

1. `loadFactContext(userId)` собирает профиль, работы, CV-списки.
2. `buildPlaceholders(ctx, lang)` создаёт карту токенов: `{ARTIST_NAME}`, `{WORK_TITLE_1}`,
   `{WORK_YEAR_1}`, `{EXH_1_VENUE}`, `{EDU_1_TITLE}` и т.п.
3. В LLM уходит **черновик с токенами** и обезличенный контекст: темы, материалы, аудитория.
   Телефон, e-mail, изображения и ссылки не передаются (проверяется тестом).
4. Ответ модели принимается, только если в нём сохранились все токены; иначе используется
   детерминированный черновик.
5. `substitute()` подставляет реальные значения.
6. `verifyFacts()` сверяет тексты с БД: каждое защищённое значение должно присутствовать.
   Расхождение → `status = blocked`, в `error` — первые 4 проблемы.
7. `translate.ts` не трогает защищённые поля: имена, названия работ и выставок остаются в оригинале.

## 6. Генерация и перевод

- **Черновики** (`lib/generation.ts`) детерминированы: BIO от 3-го лица, Statement от 1-го,
  CV из структурированных списков, райдер, описания работ. Работают без сети и ключей.
- **LLM** переписывает черновик в заданном стиле (`neutral | livelier | shorter | formal`),
  сохраняя токены. Стиль хранится в `doc_texts.regeneration_style`.
- **Перевод** — пословесные правила и словарь терминов; для EN/ZH единицы переводятся
  в дюймы, цены — в $/¥, оригинал рядом не дублируется (F5).
- Если перевод термина не найден, текст помечается `needs_review = 1` и в UI показывается
  предупреждение.

## 7. PDF «ArtPack»

`renderPackPdf({ ctx, docs, langs, single, watermark })`:

- обложка с именем, псевдонимом, контактами и портфолио;
- разделы: BIO → Artist Statement → CV → работы с подписями → технический райдер;
- 1–3 работы на страницу, подпись по эталону
  «Субботина Ольга. Зима. 2022. Холст, масло. 60х80» (для EN/ZH — конвертированные размеры);
- `single` — один файл со всеми языками, `split` — отдельный файл на язык;
- водяной знак при `trial_flag = 1`;
- CJK-шрифт подключается только если в документе есть иероглифы (иначе fontkit падает
  на подмножестве без CJK-глифов — исправленный баг);
- результат — `Buffer[]`, сохраняется в `data/packs`, запись в `pack_files`.

## 8. Безопасность и приватность

| Требование ТЗ | Реализация |
|---|---|
| Пароли только хэшами | scrypt + соль, `timingSafeEqual` |
| Согласие на обработку | обязательная галочка, `users.consent_at` |
| Фото и контакты не в LLM | payload собирается в `lib/llm.ts` из обезличенного контекста; тест |
| Доступ к PDF только владельцу | `requireUser()` + проверка `user_id` в каждом route |
| Ссылки с TTL | `email_log.expires_at` = 72 ч, `/download/:token` проверяет срок |
| Rate-limit | `lib/http.ts`, in-memory, на генерацию и загрузку |
| Удаление аккаунта | `ON DELETE CASCADE` + удаление файлов из `data/uploads` и `data/packs` |
| Секреты | только `process.env`; `.env` в `.gitignore`; логи без ключей и токенов |

## 9. GigaChat

```
lib/llm.ts
  └─ gigachatChat(messages)
       ├─ getAccessToken(): кэш → OAuth POST /api/v2/oauth
       │     headers: RqUID, Basic <GIGACHAT_CRED>, body: scope
       └─ POST /v1/chat/completions  (Bearer, User-Agent)
             очередь: один запрос одновременно (тариф физлиц)
```

- TLS: `tls.rootCertificates` + PEM Минцифры; проверка сертификата не отключается.
- Таймаут 60 с (`GIGACHAT_TIMEOUT_MS`).
- 401 сбрасывает кэш токена и повторяет авторизацию при следующем вызове.
- Диагностика `GET /api/llm/status` отдаёт `configured`, `cred: задан/не задан`, `scope`,
  `model`, наличие сертификата — без значений ключа.
- Подключение описано в `README.md` (раздел «Подключение нейросети GigaChat»).

## 10. Ограничения

Один инстанс, SQLite, фоновая сборка в процессе, in-memory rate-limit, локальные файлы.
Всё это осознанные упрощения учебного MVP; точки замены перечислены в `docs/DECISIONS.md`.
