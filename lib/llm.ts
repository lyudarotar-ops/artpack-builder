import { gigachatChat, isGigaChatConfigured, GigaChatError, gigachatConfigSummary } from './gigachat';
import { logLlmUsage } from './vk-log';
import type { Lang } from './types';

export type LlmPayload = {
  type: 'bio' | 'statement' | 'press' | 'work_desc';
  style: string;
  tokens: string[];
  context: Record<string, string>;
  draft: string;
  lang: Lang;
  /** Who triggered the request — used for VK usage reports. */
  user?: { id: string; email: string; packId?: string };
};

export type LlmUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export type LlmResult = {
  text: string;
  provider: 'gigachat' | 'openai' | 'demo';
  model?: string;
  usage?: LlmUsage;
};

const SYSTEM_PROMPT = [
  'Ты пишешь тексты для выставочного пакета художника.',
  'Правила: не придумывай факты, числа, имена и названия. Всё, что дано в фигурных скобках — плейсхолдеры,',
  'сохраняй их дословно и не заменяй. Не добавляй годы, размеры, цены и имена от себя.',
  'Пиши живым языком без клише: «ищу диалог со зрителем», «пространство для рефлексии», «осмысляя границы».',
  'Ответ — только готовый текст документа, без пояснений и заголовков.',
].join(' ');

function styleHint(style: string): string {
  if (style === 'livelier') return 'Сделай текст живее и конкретнее, добавь образ, но без новых фактов.';
  if (style === 'shorter') return 'Сократи текст примерно на треть, сохрани все плейсхолдеры.';
  if (style === 'formal') return 'Сделай тон сдержанным и формальным, без разговорных оборотов.';
  return 'Нейтральный, точный тон.';
}

function languageHint(lang: Lang): string {
  if (lang === 'en') return 'Язык ответа — английский. Плейсхолдеры остаются в исходном виде.';
  if (lang === 'zh') return 'Язык ответа — упрощённый китайский (简体中文). Плейсхолдеры остаются в исходном виде.';
  return 'Язык ответа — русский.';
}

function buildUserPrompt(payload: LlmPayload): string {
  return [
    `Тип документа: ${payload.type}. ${styleHint(payload.style)}`,
    languageHint(payload.lang),
    `Плейсхолдеры (сохранить дословно): ${payload.tokens.join(', ')}`,
    `Контекст без персональных данных: ${JSON.stringify(payload.context)}`,
    `Черновик для переработки:\n${payload.draft}`,
  ].join('\n\n');
}

/**
 * Generates prose for one document block.
 *
 * Provider order:
 *   1. GigaChat — if GIGACHAT_CRED is set in .env (main option for this project).
 *   2. OpenAI  — if OPENAI_API_KEY is set (optional fallback).
 *   3. Demo    — deterministic template, used when no provider is configured.
 *
 * The model receives only placeholder tokens and non-personal context:
 * no phone numbers, e-mail addresses or images are sent.
 */
export async function generateProse(payload: LlmPayload): Promise<LlmResult> {
  if (isGigaChatConfigured()) {
    try {
      const result = await gigachatChat(
        [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildUserPrompt(payload) },
        ],
        { temperature: payload.style === 'formal' ? 0.3 : 0.7, maxTokens: 2000 },
      );
      const usage: LlmUsage = {
        promptTokens: result.usage.prompt_tokens || 0,
        completionTokens: result.usage.completion_tokens || 0,
        totalTokens: result.usage.total_tokens || 0,
      };
      // Report usage to VK (no-op when VK is not configured)
      if (payload.user) {
        logLlmUsage({
          userId: payload.user.id,
          email: payload.user.email,
          packId: payload.user.packId,
          docType: payload.type,
          lang: payload.lang,
          model: result.model,
          promptTokens: usage.promptTokens,
          completionTokens: usage.completionTokens,
          totalTokens: usage.totalTokens,
          status: 'ok',
        });
      }
      return { text: result.content.trim(), provider: 'gigachat', model: result.model, usage };
    } catch (err) {
      // Report error to VK
      if (payload.user) {
        logLlmUsage({
          userId: payload.user.id,
          email: payload.user.email,
          packId: payload.user.packId,
          docType: payload.type,
          lang: payload.lang,
          model: process.env.GIGACHAT_MODEL || 'GigaChat-2',
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          status: 'error',
          errorMessage: err instanceof GigaChatError ? err.message : 'Unknown error',
        });
      }
      const message = err instanceof GigaChatError ? err.message : 'GigaChat: неизвестная ошибка';
      throw new Error(message);
    }
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { text: payload.draft, provider: 'demo' };

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || 'gpt-4o-mini',
        temperature: 0.7,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildUserPrompt(payload) },
        ],
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      model?: string;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('OpenAI: empty response');
    const usage: LlmUsage = {
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      totalTokens: data.usage?.total_tokens || 0,
    };
    // Report usage to VK
    if (payload.user) {
      logLlmUsage({
        userId: payload.user.id,
        email: payload.user.email,
        packId: payload.user.packId,
        docType: payload.type,
        lang: payload.lang,
        model: data.model || process.env.LLM_MODEL || 'gpt-4o-mini',
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        status: 'ok',
      });
    }
    return { text, provider: 'openai', model: data.model, usage };
  } catch (err) {
    if (payload.user) {
      logLlmUsage({
        userId: payload.user.id,
        email: payload.user.email,
        packId: payload.user.packId,
        docType: payload.type,
        lang: payload.lang,
        model: process.env.LLM_MODEL || 'gpt-4o-mini',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        status: 'error',
        errorMessage: (err as Error).message,
      });
    }
    // eslint-disable-next-line no-console
    console.warn('[llm] OpenAI failed, using demo provider:', (err as Error).message);
    return { text: payload.draft, provider: 'demo' };
  }
}

export function llmProviderName(): 'gigachat' | 'openai' | 'demo' {
  if (isGigaChatConfigured()) return 'gigachat';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return 'demo';
}

export function llmStatus() {
  if (isGigaChatConfigured()) return gigachatConfigSummary();
  if (process.env.OPENAI_API_KEY) {
    return { provider: 'openai' as const, configured: true, model: process.env.LLM_MODEL || 'gpt-4o-mini' };
  }
  return { provider: 'demo' as const, configured: false };
}

export function tokensIn(text: string): string[] {
  return Array.from(new Set(Array.from(text.matchAll(/\{([A-Z0-9_]+)\}/g)).map((m) => m[1])));
}

export function assertLang(value: string): Lang {
  if (value === 'ru' || value === 'en' || value === 'zh') return value;
  throw new Error(`Unsupported language: ${value}`);
}
