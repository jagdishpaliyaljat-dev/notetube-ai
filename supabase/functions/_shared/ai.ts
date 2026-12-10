/**
 * Provider-agnostic AI layer.
 *
 * AI_PROVIDER = gemini | openrouter | openai | openai-compatible
 * Only Gemini can read a YouTube URL directly (used as transcript fallback).
 * Every other provider consumes plain transcript text.
 */

import { AppError, toAppError } from './errors.ts';
import type { Segment } from './types.ts';

export type Provider = 'gemini' | 'openrouter' | 'openai' | 'openai-compatible';

interface ProviderConfig {
  provider: Provider;
  baseUrl: string;
  apiKey: string;
  label: string;
}

function env(name: string): string {
  return (Deno.env.get(name) ?? '').trim();
}

function providerList(): Provider[] {
  const primary = (env('AI_PROVIDER') || 'gemini').toLowerCase();
  const fallback = (env('AI_FALLBACK_PROVIDER') || '').toLowerCase();
  const valid = (p: string): p is Provider =>
    ['gemini', 'openrouter', 'openai', 'openai-compatible'].includes(p);
  const list: Provider[] = [];
  if (valid(primary)) list.push(primary);
  if (valid(fallback) && fallback !== primary) list.push(fallback);
  return list.length ? list : ['gemini'];
}

function configFor(provider: Provider): ProviderConfig {
  if (provider === 'gemini') {
    return {
      provider,
      baseUrl: env('AI_BASE_URL') || 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: env('GEMINI_API_KEY') || env('AI_API_KEY'),
      label: 'Gemini'
    };
  }
  if (provider === 'openrouter') {
    return {
      provider,
      baseUrl: env('AI_BASE_URL') || 'https://openrouter.ai/api/v1',
      apiKey: env('OPENROUTER_API_KEY') || env('AI_API_KEY'),
      label: 'OpenRouter'
    };
  }
  return {
    provider,
    baseUrl: env('AI_BASE_URL') || 'https://api.openai.com/v1',
    apiKey: env('AI_API_KEY'),
    label: provider === 'openai' ? 'OpenAI' : 'AI provider'
  };
}

function modelsFor(provider: Provider): { text: string; mcq: string } {
  const fallbackModel = env('AI_MODEL') || (provider === 'gemini' ? 'gemini-flash-latest' : '');
  return {
    text: env('AI_MODEL_NOTES') || fallbackModel,
    mcq: env('AI_MODEL_MCQ') || env('AI_MODEL_NOTES') || fallbackModel
  };
}

/** Strip markdown fences and grab the outermost JSON object/array. */
export function parseJsonLoose<T>(text: string): T {
  if (!text || !text.trim()) throw new AppError('AI_FAILED', 'AI returned an empty response');
  let body = text.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(body);
  if (fence) body = fence[1].trim();
  try {
    return JSON.parse(body) as T;
  } catch {
    const objStart = body.indexOf('{');
    const objEnd = body.lastIndexOf('}');
    if (objStart >= 0 && objEnd > objStart) {
      try {
        return JSON.parse(body.slice(objStart, objEnd + 1)) as T;
      } catch {
        /* fall through */
      }
    }
    const arrStart = body.indexOf('[');
    const arrEnd = body.lastIndexOf(']');
    if (arrStart >= 0 && arrEnd > arrStart) {
      try {
        return JSON.parse(body.slice(arrStart, arrEnd + 1)) as T;
      } catch {
        /* fall through */
      }
    }
    throw new AppError('AI_FAILED', 'AI returned invalid JSON');
  }
}

async function httpJson(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  providerLabel: string
): Promise<{ status: number; body: string }> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'TimeoutError' || name === 'AbortError') {
      throw new AppError('AI_FAILED', `${providerLabel} timed out — try again`);
    }
    throw new AppError('NETWORK', `${providerLabel} is unreachable`);
  }
  const body = await res.text();
  if (res.status === 429) {
    throw new AppError('RATE_LIMITED', `${providerLabel} rate limit reached — try again in a minute`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new AppError('AI_FAILED', `${providerLabel} rejected the API key`);
  }
  return { status: res.status, body };
}

/* ------------------------------------------------------------------------- */
/*  Gemini                                                                   */
/* ------------------------------------------------------------------------- */

interface GeminiCandidate {
  name?: string;
  supportedGenerationMethods?: string[];
}

let geminiCache: string[] | null = null;

async function geminiModels(cfg: ProviderConfig): Promise<string[]> {
  if (geminiCache) return geminiCache;
  try {
    const res = await fetch(
      `${cfg.baseUrl.replace(/\/$/, '')}/models?key=${encodeURIComponent(cfg.apiKey)}&pageSize=200`,
      { signal: AbortSignal.timeout(15_000) }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { models?: GeminiCandidate[] };
    const names = (data.models ?? [])
      .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter((m) => m && !/embedding|aqa|imagen|veo|tts|native-audio|live/i.test(m));
    geminiCache = names;
    return names;
  } catch {
    return [];
  }
}

function geminiModelCandidates(preferred: string, listed: string[]): string[] {
  const out: string[] = [];
  const push = (m: string) => {
    const clean = m.replace(/^models\//, '').trim();
    if (clean && !out.includes(clean)) out.push(clean);
  };
  if (preferred) push(preferred);
  for (const alias of ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash']) push(alias);
  const grade = (m: string): number => {
    let s = 0;
    if (/flash/i.test(m)) s += 20;
    if (/pro/i.test(m)) s += 8;
    if (/thinking|exp|preview|image|native|audio/i.test(m)) s -= 12;
    if (/lite/i.test(m)) s -= 4;
    const version = /gemini-(\d+(?:\.\d+)?)/i.exec(m);
    if (version) s += Math.min(30, Number(version[1]) * 4);
    return s;
  };
  for (const m of [...listed].sort((a, b) => grade(b) - grade(a))) push(m);
  return out;
}

interface GeminiPart {
  text?: string;
  fileData?: { fileUri: string; mimeType?: string };
  videoMetadata?: { contentLayers?: string[] };
}

async function geminiCall(
  cfg: ProviderConfig,
  model: string,
  system: string | null,
  parts: GeminiPart[],
  opts: { temperature: number; maxTokens: number; json: boolean; timeoutMs: number }
): Promise<string> {
  const url = `${cfg.baseUrl.replace(/\/$/, '')}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: opts.temperature,
      maxOutputTokens: opts.maxTokens,
      ...(opts.json ? { responseMimeType: 'application/json' } : {}),
      ...(/2\.5-flash/i.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {})
    }
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };

  const res = await httpJson(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    },
    opts.timeoutMs,
    cfg.label
  );

  if (res.status >= 400) {
    throw new AppError('AI_FAILED', `Gemini ${res.status}: ${res.body.slice(0, 240)}`);
  }

  const data = JSON.parse(res.body) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  const blocked = data.promptFeedback?.blockReason;
  if (blocked) throw new AppError('AI_FAILED', `AI blocked this content (${blocked})`);
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts ?? []).map((p) => p.text ?? '').join('');
  if (!text.trim()) {
    const finish = candidate?.finishReason ?? 'no output';
    throw new AppError('AI_FAILED', `AI returned no text (${finish})`);
  }
  return text;
}

async function geminiGenerate(
  cfg: ProviderConfig,
  preferredModel: string,
  system: string | null,
  prompt: string,
  opts: { temperature: number; maxTokens: number; json: boolean; timeoutMs: number }
): Promise<string> {
  const listed = await geminiModels(cfg);
  const candidates = geminiModelCandidates(preferredModel, listed);
  let lastError: unknown = null;
  for (const model of candidates.slice(0, 4)) {
    try {
      return await geminiCall(cfg, model, system, [{ text: prompt }], opts);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : '';
      // Only model-availability errors are worth retrying with another model.
      if (!/404|not found|not supported|does not support|invalid model/i.test(msg)) throw err;
    }
  }
  throw toAppError(lastError);
}

/* ------------------------------------------------------------------------- */
/*  OpenAI-compatible (OpenAI, OpenRouter, custom gateways)                  */
/* ------------------------------------------------------------------------- */

async function chatGenerate(
  cfg: ProviderConfig,
  model: string,
  system: string,
  prompt: string,
  opts: { temperature: number; maxTokens: number; json: boolean; timeoutMs: number }
): Promise<string> {
  if (!model) throw new AppError('AI_FAILED', 'AI_MODEL_NOTES is not configured');
  const url = `${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.apiKey}`
  };
  if (cfg.provider === 'openrouter') {
    headers['HTTP-Referer'] = env('APP_ORIGIN') || 'https://notetube.ai';
    headers['X-Title'] = 'NoteTube AI';
  }
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: prompt }
  ];
  const base = {
    model,
    messages,
    temperature: opts.temperature,
    max_tokens: opts.maxTokens
  };

  const attempt = async (jsonMode: boolean) =>
    httpJson(
      url,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(jsonMode ? { ...base, response_format: { type: 'json_object' } } : base)
      },
      opts.timeoutMs,
      cfg.label
    );

  let res = await attempt(opts.json);
  // Some gateways/models reject response_format; retry once without it.
  if (opts.json && res.status === 400 && /response_format|json mode/i.test(res.body)) {
    res = await attempt(false);
  }
  if (res.status >= 400) {
    throw new AppError('AI_FAILED', `${cfg.label} ${res.status}: ${res.body.slice(0, 240)}`);
  }
  const data = JSON.parse(res.body) as {
    choices?: { message?: { content?: string | { text?: string }[] } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  const text = Array.isArray(content) ? content.map((c) => c.text ?? '').join('') : content ?? '';
  if (!text.trim()) throw new AppError('AI_FAILED', 'AI returned an empty response');
  return text;
}

/* ------------------------------------------------------------------------- */
/*  Public API                                                               */
/* ------------------------------------------------------------------------- */

export interface GenerateArgs {
  system?: string | null;
  prompt: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  timeoutMs?: number;
}

/**
 * Generate text with the configured provider, falling back to
 * AI_FALLBACK_PROVIDER when the primary fails.
 */
export async function generateText(args: GenerateArgs): Promise<string> {
  const providers = providerList();
  let lastError: unknown = null;

  for (const provider of providers) {
    const cfg = configFor(provider);
    if (!cfg.apiKey) {
      lastError = new AppError('AI_FAILED', `${cfg.label} API key is missing on the server`);
      continue;
    }
    const models = modelsFor(provider);
    const model = args.model || models.text;
    const opts = {
      temperature: args.temperature ?? 0.35,
      maxTokens: args.maxTokens ?? 8192,
      json: args.json ?? true,
      timeoutMs: Math.min(args.timeoutMs ?? 95_000, 140_000)
    };
    try {
      const text =
        provider === 'gemini'
          ? await geminiGenerate(cfg, model, args.system ?? null, args.prompt, opts)
          : await chatGenerate(cfg, model, args.system ?? '', args.prompt, opts);
      return text;
    } catch (err) {
      lastError = err;
    }
  }

  throw toAppError(lastError ?? new AppError('AI_FAILED', 'No AI provider configured'));
}

/* ------------------------------------------------------------------------- */
/*  Gemini YouTube transcript layer                                          */
/* ------------------------------------------------------------------------- */

export function geminiAvailable(): boolean {
  return Boolean(env('GEMINI_API_KEY') || (env('AI_PROVIDER') === 'gemini' && env('AI_API_KEY')));
}

/** Model override for MCQ generation (empty = provider default). */
export function configuredMcqModel(): string {
  return env('AI_MODEL_MCQ');
}

export interface RawTranscriptSegment {
  start?: number | string;
  end?: number | string;
  text?: string;
}

function clockToSeconds(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  const raw = String(value ?? '').trim();
  if (!raw) return 0;
  if (/^\d+(\.\d+)?$/.test(raw)) return Math.max(0, Number(raw));
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d+))?$/.exec(raw);
  if (!m) return 0;
  const h = Number(m[1] ?? 0);
  const min = Number(m[2] ?? 0);
  const sec = Number(m[3] ?? 0);
  return h * 3600 + min * 60 + sec;
}

const TRANSCRIPT_PROMPT = `You are extracting the spoken content of this YouTube video for a study-notes pipeline.

Return ONLY a JSON object shaped exactly like:
{"segments":[{"start":"mm:ss","end":"mm:ss","text":"..."}]}

Rules:
- Cover the whole video from first word to last word, in order.
- Each segment should cover roughly 20-40 seconds of speech; timestamps must be the real timestamps from the video.
- Write the words as spoken (or a faithful, lightly cleaned version). Keep all facts, formulas, numbers, dates, names and examples.
- Do not summarize, add commentary, invent content, or use markdown.
- If the speech is Hindi/Hinglish, keep the original words (Devanagari or Roman as spoken).
- No text before or after the JSON.`;

/**
 * Ask Gemini to read a public YouTube URL using the transcript content layer.
 * Returns timestamped segments, normalized to seconds.
 */
export async function geminiTranscript(url: string): Promise<{ segments: Segment[]; rawText: string }> {
  const cfg = configFor('gemini');
  if (!cfg.apiKey) throw new AppError('NO_TRANSCRIPT', 'Captions are unavailable and Gemini is not configured');

  const model = env('AI_MODEL_TRANSCRIPT') || modelsFor('gemini').text || 'gemini-flash-latest';
  const parts: GeminiPart[] = [
    { fileData: { fileUri: url }, videoMetadata: { contentLayers: ['TRANSCRIPT'] } },
    { text: TRANSCRIPT_PROMPT }
  ];

  const opts = {
    temperature: 0.1,
    maxTokens: 49_152,
    json: true,
    timeoutMs: 135_000
  };

  let text: string;
  try {
    text = await geminiCall(cfg, model, null, parts, opts);
  } catch (err) {
    // Older API surfaces reject videoMetadata.contentLayers; try a plain URL part.
    const msg = err instanceof Error ? err.message : '';
    if (!/video_metadata|content.?layers|unknown field|invalid argument|400/i.test(msg)) throw err;
    text = await geminiCall(cfg, model, null, [{ fileData: { fileUri: url } }, { text: TRANSCRIPT_PROMPT }], opts);
  }

  const parsed = parseJsonLoose<{ segments?: RawTranscriptSegment[] } | RawTranscriptSegment[]>(text);
  const rawSegments = Array.isArray(parsed) ? parsed : parsed.segments ?? [];
  const segments: Segment[] = [];
  for (const raw of rawSegments) {
    const body = String(raw?.text ?? '').replace(/\s+/g, ' ').trim();
    if (!body) continue;
    const start = clockToSeconds(raw.start);
    const end = Math.max(start + 1, clockToSeconds(raw.end) || start + 30);
    segments.push({ start, end, text: body });
  }
  if (segments.length < 2) throw new AppError('NO_TRANSCRIPT', 'The AI could not read this video\'s speech');
  return { segments, rawText: text };
}
