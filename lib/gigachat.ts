import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import tls from 'node:tls';
import { randomUUID } from 'node:crypto';

/**
 * GigaChat API client.
 *
 * Secrets are read only from environment variables:
 *   GIGACHAT_CRED   — authorization key (Base64 of "Client ID:Client Secret")
 *   GIGACHAT_SCOPE  — GIGACHAT_API_PERS (individuals) | GIGACHAT_API_B2B | GIGACHAT_API_CORP
 *   GIGACHAT_MODEL  — GigaChat-2 (default) | GigaChat-2-Pro | GigaChat-2-Max
 *
 * The key is never logged, never returned to the browser and never embedded in source code.
 */

const OAUTH_URL = process.env.GIGACHAT_OAUTH_URL || 'https://ngw.devices.sberbank.ru:9443/api/v2/oauth';
const API_BASE = process.env.GIGACHAT_BASE_URL || 'https://api.giga.chat';
const CA_CERT_PATH =
  process.env.GIGACHAT_CA_CERT || path.join(process.cwd(), 'certs', 'russian_trusted_root_ca.crt');
const DEFAULT_SCOPE = process.env.GIGACHAT_SCOPE || 'GIGACHAT_API_PERS';
const DEFAULT_MODEL = process.env.GIGACHAT_MODEL || 'GigaChat-2';
const REQUEST_TIMEOUT_MS = Number(process.env.GIGACHAT_TIMEOUT_MS || 60_000);

type TokenState = { value: string; expiresAt: number };

declare global {
  // eslint-disable-next-line no-var
  var __gigachatToken: TokenState | undefined;
  // eslint-disable-next-line no-var
  var __gigachatQueue: Promise<unknown> | undefined;
}

export class GigaChatError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function isGigaChatConfigured(): boolean {
  return Boolean(process.env.GIGACHAT_CRED && process.env.GIGACHAT_CRED.trim());
}

/**
 * Node replaces the default trust store when `ca` is passed, so the MinDigital root
 * is appended to Node's bundled roots instead of replacing them.
 */
function buildCaBundle(): string[] | undefined {
  try {
    if (!fs.existsSync(CA_CERT_PATH)) return undefined;
    const extra = fs.readFileSync(CA_CERT_PATH, 'utf8');
    if (!extra.includes('BEGIN CERTIFICATE')) return undefined;
    return [...tls.rootCertificates, extra];
  } catch {
    return undefined;
  }
}

type HttpResult = { status: number; body: string };

function httpsRequest(
  url: string,
  options: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string },
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const ca = buildCaBundle();
    const req = https.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || 443,
        path: `${target.pathname}${target.search}`,
        method: options.method,
        headers: options.headers,
        ca,
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({ status: res.statusCode || 0, body: Buffer.concat(chunks).toString('utf8') });
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new GigaChatError('GigaChat: превышено время ожидания ответа', 0, 'timeout'));
    });
    req.on('error', (err: NodeJS.ErrnoException) => {
      if (err instanceof GigaChatError) return reject(err);
      const hint =
        err.code === 'SELF_SIGNED_CERT_IN_CHAIN' || err.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'
          ? ' Проверьте корневой сертификат Минцифры в certs/russian_trusted_root_ca.crt.'
          : '';
      // Never include headers or credentials in the message.
      reject(new GigaChatError(`GigaChat: сетевая ошибка (${err.code || 'unknown'}).${hint}`, 0, err.code));
    });
    if (options.body) req.write(options.body);
    req.end();
  });
}

function safeMessage(body: string): string {
  try {
    const data = JSON.parse(body) as { message?: string; error?: { message?: string } };
    const message = data.message || data.error?.message;
    if (message) return String(message).slice(0, 300);
  } catch {
    /* not JSON */
  }
  return body.slice(0, 200);
}

async function requestAccessToken(): Promise<string> {
  const cred = process.env.GIGACHAT_CRED?.trim();
  if (!cred) throw new GigaChatError('GigaChat не настроен: задайте GIGACHAT_CRED в .env', 0, 'not_configured');

  const body = new URLSearchParams({ scope: DEFAULT_SCOPE }).toString();
  const res = await httpsRequest(OAUTH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      RqUID: randomUUID(),
      Authorization: `Basic ${cred}`,
      'User-Agent': 'artpack-builder',
      'Content-Length': Buffer.byteLength(body).toString(),
    },
    body,
  });

  if (res.status !== 200) {
    throw new GigaChatError(
      `GigaChat: не удалось получить токен (HTTP ${res.status}): ${safeMessage(res.body)}`,
      res.status,
      'oauth',
    );
  }
  let data: { access_token?: string; expires_at?: number };
  try {
    data = JSON.parse(res.body) as { access_token?: string; expires_at?: number };
  } catch {
    throw new GigaChatError('GigaChat: некорректный ответ авторизации', 0, 'oauth_parse');
  }
  if (!data.access_token) throw new GigaChatError('GigaChat: пустой access_token', 0, 'oauth_empty');

  const expiresAt = data.expires_at ? data.expires_at / 1000 : Date.now() / 1000 + 30 * 60;
  global.__gigachatToken = { value: data.access_token, expiresAt };
  return data.access_token;
}

async function getAccessToken(): Promise<string> {
  const cached = global.__gigachatToken;
  const now = Date.now() / 1000;
  if (cached && now < cached.expiresAt - 60) return cached.value;
  return requestAccessToken();
}

/** Individuals get a single parallel stream, so requests are serialized. */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const previous = global.__gigachatQueue ?? Promise.resolve();
  const next = previous.then(task, task);
  global.__gigachatQueue = next.catch(() => undefined);
  return next;
}

export type GigaChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type GigaChatCompletion = {
  content: string;
  usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  model: string;
};

export async function gigachatChat(
  messages: GigaChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
): Promise<GigaChatCompletion> {
  return enqueue(async () => {
    const token = await getAccessToken();
    const payload = JSON.stringify({
      model: DEFAULT_MODEL,
      messages,
      temperature: options.temperature ?? 0.6,
      max_tokens: options.maxTokens ?? 1500,
    });

    const res = await httpsRequest(`${API_BASE}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'artpack-builder',
        'Content-Length': Buffer.byteLength(payload).toString(),
      },
      body: payload,
    });

    if (res.status === 401) {
      // Token could be revoked; drop the cache so the next call re-authorizes once.
      global.__gigachatToken = undefined;
      throw new GigaChatError(`GigaChat: авторизация отклонена (HTTP 401): ${safeMessage(res.body)}`, 401, 'unauthorized');
    }
    if (res.status !== 200) {
      throw new GigaChatError(
        `GigaChat: ошибка запроса (HTTP ${res.status}): ${safeMessage(res.body)}`,
        res.status,
        'chat',
      );
    }

    let data: {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      model?: string;
    };
    try {
      data = JSON.parse(res.body);
    } catch {
      throw new GigaChatError('GigaChat: некорректный JSON в ответе', 0, 'chat_parse');
    }

    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      const reason = data.choices?.[0]?.finish_reason || 'unknown';
      throw new GigaChatError(`GigaChat: пустой ответ модели (finish_reason: ${reason})`, 0, 'chat_empty');
    }
    return { content, usage: data.usage ?? {}, model: data.model || DEFAULT_MODEL };
  });
}

/** Diagnostic helper: shows the configuration state without exposing the key. */
export function gigachatConfigSummary() {
  return {
    provider: 'gigachat' as const,
    configured: isGigaChatConfigured(),
    cred: process.env.GIGACHAT_CRED ? 'задан' : 'не задан',
    scope: DEFAULT_SCOPE,
    model: DEFAULT_MODEL,
    caCertificate: fs.existsSync(CA_CERT_PATH) ? 'найден' : 'не найден',
    baseUrl: API_BASE,
  };
}
