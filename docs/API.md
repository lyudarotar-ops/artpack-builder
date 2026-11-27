# API

Все маршруты — Next.js route handlers под `app/api`. Ответы — JSON, кроме PDF и изображений.
Аутентификация — cookie сессии (`artpack_session`, httpOnly). Без сессии `requireUser()`
возвращает `401 {"error":"Требуется вход в аккаунт"}`.

Формат ошибки: `{ "error": "текст для пользователя" }`, при необходимости с `code`.

## Аутентификация

| Метод | Путь | Тело | Ответ |
|---|---|---|---|
| POST | `/api/auth/register` | `{ email, password, consent }` | `{ ok, user }` или `400` |
| POST | `/api/auth/login` | `{ email, password }` | `{ ok, user }` или `401` |
| POST | `/api/auth/logout` | — | `{ ok }` |
| GET | `/api/auth/me` | — | `{ user }` или `401` |

Требования: e-mail валиден, пароль ≥ 8 символов, `consent === true` (согласие на обработку данных).

## Профиль (F1)

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/profile` | профиль + `education`, `exhibitions`, `grants`, `publications` |
| PUT | `/api/profile` | сохранить всё целиком (транзакция) |

Ограничения: `bio_source` ≤ 1000 знаков (иначе `400 «BIO превышает 1000 знаков»`),
пустые строки справочников отбрасываются.

## Работы и изображения (F2)

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/works` | список работ пользователя |
| POST | `/api/works` | создать работу; лимит 25 |
| PUT | `/api/works/:id` | обновить работу |
| DELETE | `/api/works/:id` | удалить работу |
| POST | `/api/upload` | `multipart/form-data` поле `file` (JPEG) |
| GET | `/api/images/:id` | отдать изображение владельцу |

`POST /api/upload` проверяет MIME, сигнатуру JPEG, размер ≤ 10 МБ и квоту 100 МБ.
Ответ: `{ ok, image: { id, width, height, size }, warning }`, где `warning` — текст
о низком разрешении (не блокирует). Коды: `400` — не JPEG / слишком большой файл,
`413` — превышена квота (`code: "storage_limit"`).

## Пакеты (F6–F8)

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/packs` | список пакетов пользователя |
| POST | `/api/packs` | создать пакет `{ languages: ["ru","en","zh"], pdfMode: "single"\|"split" }` |
| GET | `/api/packs/:id` | `{ pack, texts, files }` — используется для polling прогресса |
| POST | `/api/packs/:id/confirm-facts` | подтвердить факты (S7) |
| POST | `/api/packs/:id/build` | запустить сборку |
| GET | `/api/packs/:id/pdf?lang=all&download=1` | PDF (inline/attachment) |
| GET | `/api/packs/:id/texts` | тексты документов |
| PUT | `/api/packs/:id/texts` | ручная правка `{ type, lang, content }` |
| POST | `/api/packs/:id/regenerate` | перегенерация блока `{ type, lang, style }` |

Особенности:

- `POST /build` без подтверждения фактов → `403`. Повторный вызов при `running` идемпотентен.
- Пробный тариф: одна сборка; повторная → `402` с предложением подписки.
- Rate-limit сборки: 5 запусков за 10 минут на пользователя, иначе `429`.
- `POST /regenerate` для блока с `edited_by_user = 1` → `409` (ручная правка неприкосновенна).
- `style`: `neutral | livelier | shorter | formal`.
- `GET /pdf` при `status !== 'ready'` → `409`.

## Email и ссылки (F10)

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/api/email` | `{ packId, email? }` → `{ ok, mock, link, expiresAt }` |
| GET | `/download/:token` | скачать PDF по ссылке |

TTL ссылки — 72 часа. Истёкшая ссылка → `410 «Срок ссылки истёк»`, неизвестная → `404`.
Без `SMTP_URL` письмо не отправляется (`mock: true`), ссылка возвращается в UI.

## Биллинг (F9)

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/billing` | `{ subscribed, status, until }` |
| POST | `/api/billing` | демо-оплата: подписка на 30 дней |
| DELETE | `/api/billing` | отмена автоплатежа, доступ до конца периода |
| PUT | `/api/billing` | вебхук Tilda `{ email, event }`, заголовок `x-tilda-secret` |

## Аккаунт и интерфейс

| Метод | Путь | Назначение |
|---|---|---|
| DELETE | `/api/account` | удалить аккаунт: файлы, записи (каскад), сессия |
| POST | `/api/locale` | `{ locale: "ru"\|"en"\|"zh" }` — язык интерфейса в cookie |
| GET | `/api/llm/status` | диагностика LLM без секретов |
| GET | `/api/vk/status` | диагностика VK-бота и статистика логов |
| GET | `/api/health` | health-check без авторизации (см. ниже) |

### `GET /api/health`

Публичный маршрут, не требует сессии, не обращается к БД и не имеет побочных эффектов.
Удобен для мониторинга и проверки доступности на хостинге.

```json
{
  "ok": true,
  "name": "ArtPack Builder",
  "version": "1.0.0",
  "platform": "production",
  "uptime_seconds": 128.4,
  "now": "2026-11-27T12:00:00.000Z"
}
```

### `GET /api/llm/status`

```json
{
  "provider": "gigachat",
  "configured": true,
  "cred": "задан",
  "scope": "GIGACHAT_API_PERS",
  "model": "GigaChat-2",
  "caCertificate": "найден",
  "baseUrl": "https://api.giga.chat"
}
```

Без ключа: `{ "provider": "demo", "configured": false }`.
Ни ключ, ни токен доступа в ответе не появляются никогда.

### `GET /api/vk/status`

```json
{
  "configured": true,
  "groupId": "123456789",
  "peerId": "987654321",
  "sendInterval": 30000,
  "stats": { "total": 12, "sent": 10, "pending": 2, "tokens": 8453 }
}
```

- `configured` — `true` если `VK_GROUP_ID` и `VK_GROUP_TOKEN` заданы.
- `stats.total` — всего записей в БД (включая отправленные).
- `stats.pending` — неотправленных (ждут бота).
- `stats.sent` — успешно отправленных в VK.
- `stats.tokens` — сумма всех `total_tokens`.
