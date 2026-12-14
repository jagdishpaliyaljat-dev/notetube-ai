/**
 * Direct browser → Google Gemini client.
 *
 * The user's key is read from device settings and attached to the request
 * header. There is no Disha AI server in the path, and no note data is stored
 * anywhere except the phone.
 */

import { AppError, type McqCountPref, type NotesData, type NotesLang, type NotesStyle } from '@/lib/types'
import { buildNotesPrompt, NOTES_RESPONSE_SCHEMA, NOTES_SYSTEM } from './ai/prompts'
import { normalizeGeneratedNotes } from './ai/schema'
import { bundledApiKey, currentApiKeys, useSettings } from './settings'

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta'

interface GeminiModel {
  name?: string
  supportedGenerationMethods?: string[]
}

interface ModelCache {
  key: string
  models: string[]
  at: number
}

let modelCache: ModelCache | null = null
const MODEL_CACHE_MS = 10 * 60_000

async function readError(res: Response): Promise<string> {
  try {
    const data = (await res.clone().json()) as { error?: { message?: string; status?: string } }
    return data.error?.message || data.error?.status || `HTTP ${res.status}`
  } catch {
    try {
      return (await res.clone().text()).slice(0, 300)
    } catch {
      return `HTTP ${res.status}`
    }
  }
}

/**
 * Sends a request with the API key, then retries once as an OAuth bearer
 * token when Google rejects the header scheme. This supports AIza keys, new
 * AQ. auth keys and OAuth access tokens without asking the user which kind
 * they pasted.
 */
async function request(path: string, init: RequestInit, apiKey: string): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('x-goog-api-key', apiKey)

  let res = await fetch(`${API_BASE}${path}`, { ...init, headers })
  if (res.status !== 400 && res.status !== 401 && res.status !== 403) return res

  const message = await readError(res)
  const keyRejected = res.status !== 400 || /api key not valid|api_key_invalid|api key expired/i.test(message)
  if (!keyRejected) return res

  headers.delete('x-goog-api-key')
  headers.set('Authorization', `Bearer ${apiKey}`)
  res = await fetch(`${API_BASE}${path}`, { ...init, headers })
  return res
}

/** True when the failure is tied to this key (quota/limit exhausted or key rejected). */
function isKeyRotationError(status: number, message: string): boolean {
  if (status === 429) return true
  if (/RESOURCE_EXHAUSTED|quota|rate.?limit|too many requests/i.test(message)) return true
  if (status === 401 || status === 403) return true
  if (status === 400 && /api key not valid|api_key_invalid|api key expired/i.test(message)) return true
  return false
}

/**
 * Tries each saved key in rotation order (active first). When a key's limit
 * is exhausted or it is rejected, the next saved key is used automatically;
 * the key that succeeds becomes the new active key.
 */
async function requestRotated(path: string, init: RequestInit, preferredKey: string): Promise<Response> {
  const keys = currentApiKeys(preferredKey)
  let lastRes: Response | null = null
  let lastErr: unknown = null

  for (const key of keys) {
    let res: Response
    try {
      res = await request(path, init, key)
    } catch (err) {
      if (init.signal?.aborted) throw err
      lastErr = err
      continue
    }
    if (res.ok) {
      useSettings.getState().setActiveKeyValue(key)
      return res
    }
    lastRes = res
    if (!isKeyRotationError(res.status, await readError(res))) return res
  }

  if (lastRes) return lastRes
  throw lastErr instanceof Error ? lastErr : new Error('Network request failed')
}

async function errorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string; status?: string } }
    return data.error?.message || data.error?.status || `HTTP ${res.status}`
  } catch {
    try {
      return (await res.text()).slice(0, 300)
    } catch {
      return `HTTP ${res.status}`
    }
  }
}

function mapHttpError(status: number, message: string): AppError {
  if (status === 400 && /api key not valid|api_key_invalid/i.test(message)) {
    return new AppError('API_KEY_INVALID', message)
  }
  if (status === 401 || status === 403) return new AppError('API_KEY_INVALID', message)
  if (status === 404) return new AppError('AI_FAILED', message || 'Model not found')
  if (status === 429) return new AppError('RATE_LIMITED', message)
  if (status >= 500) return new AppError('AI_FAILED', message || 'Gemini is temporarily unavailable')
  return new AppError('AI_FAILED', message)
}

export async function listModels(apiKey: string): Promise<string[]> {
  let res: Response
  try {
    res = await request('/models?pageSize=200', { headers: {} }, apiKey)
  } catch (err) {
    throw new AppError('NETWORK', err instanceof Error ? err.message : undefined)
  }
  if (!res.ok) throw mapHttpError(res.status, await errorMessage(res))

  const data = (await res.json()) as { models?: GeminiModel[] }
  const names = (data.models ?? [])
    .filter((model) => (model.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((model) => (model.name ?? '').replace(/^models\//, ''))
    .filter(Boolean)
    // Keep text models only: TTS, image, music, embedding and research models
    // can be listed here but cannot write notes.
    .filter(
      (name) =>
        !/(?:^|[-.])(tts|image|banana|lyria|embedding|aqa|robotics|computer-use|deep-research|transcribe)(?:$|[-.])/i.test(
          name
        ) && !/antigravity|gemini-omni/i.test(name)
    )
    // Retired model ids still appear in /models for old keys but 404 for new
    // ones. Map them away instead of selecting them.
    .filter((name) => !/^gemini-(?:1\.|2\.0|2\.5)/i.test(name))

  modelCache = { key: apiKey, models: names, at: Date.now() }
  return names
}

export async function validateApiKey(apiKey: string): Promise<{ models: string[] }> {
  const key = apiKey.trim()
  if (key.length < 12) throw new AppError('API_KEY_INVALID', 'That key looks too short.')
  return { models: await listModels(key) }
}

async function resolveModel(apiKey: string, preferred: string): Promise<string> {
  const cached = modelCache
  const models =
    cached && cached.key === apiKey && Date.now() - cached.at < MODEL_CACHE_MS
      ? cached.models
      : await listModels(apiKey).catch(() => [])

  if (!models.length) return preferred
  if (models.includes(preferred)) return preferred

  return (
    models.find((m) => m === 'gemini-flash-latest') ??
    models.find((m) => /^gemini-3\.\d+-flash$/.test(m)) ??
    models.find((m) => /flash/.test(m) && !/lite|8b/.test(m)) ??
    models.find((m) => /flash/.test(m)) ??
    models.find((m) => /pro/.test(m)) ??
    models[0] ??
    preferred
  )
}

function extractJson(text: string): string {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start >= 0 && end > start) return cleaned.slice(start, end + 1)
  return cleaned
}

export interface GenerateNotesInput {
  videoId: string
  url: string
  videoTitle: string
  channel: string
  durationSec: number
  language: NotesLang
  style: NotesStyle
  mcqCount: McqCountPref
  apiKey: string
  model: string
  signal?: AbortSignal
  onModel?: (model: string) => void
}

export async function generateNotes(input: GenerateNotesInput): Promise<NotesData> {
  const apiKey = input.apiKey.trim() || bundledApiKey()
  if (!apiKey) throw new AppError('API_KEY_INVALID', 'Add your Gemini API key in Profile → AI settings.')

  // Optimistic: trust the saved model and generate immediately. Listing
  // models first costs a cold-start round trip on every app launch; if the
  // model is retired (404) the fallback loop below resolves one lazily.
  const preferredModel = input.model.trim()
  const model =
    preferredModel && !/^gemini-(?:1\.|2\.0|2\.5)/i.test(preferredModel)
      ? preferredModel
      : await resolveModel(apiKey, input.model)
  input.onModel?.(model)

  const prompt = buildNotesPrompt({
    language: input.language,
    style: input.style,
    mcqCount: input.mcqCount,
    videoTitle: input.videoTitle,
    channel: input.channel,
    durationSec: input.durationSec
  })

  const body = {
    systemInstruction: { parts: [{ text: NOTES_SYSTEM }] },
    contents: [
      {
        role: 'user',
        parts: [{ file_data: { file_uri: input.url } }, { text: prompt }]
      }
    ],
    generationConfig: {
      temperature: 0.35,
      topP: 0.95,
      maxOutputTokens: input.mcqCount === 'auto' || input.mcqCount > 30 ? 65536 : 32768,
      responseMimeType: 'application/json',
      responseSchema: NOTES_RESPONSE_SCHEMA
    }
  }

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 9 * 60_000)
  const onAbort = () => controller.abort()
  input.signal?.addEventListener('abort', onAbort, { once: true })

  // If a model was retired while the app was installed (404) or is briefly
  // overloaded (503), retry with another text model before failing the job.
  const fallbacks = ['gemini-flash-latest', 'gemini-3.5-flash-lite'].filter(
    (m) => m !== model && (modelCache?.models ?? []).includes(m)
  )
  const attempts = [model, ...fallbacks]

  let res: Response | null = null
  let triedList = Boolean(modelCache?.models?.length)
  try {
    for (let i = 0; i < attempts.length; i++) {
      const candidate = attempts[i]
      res = await requestRotated(
        `/models/${encodeURIComponent(candidate)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal
        },
        apiKey
      )
      if (res.ok || (res.status !== 404 && res.status !== 503) || input.signal?.aborted) break
      if (i === attempts.length - 1 && !triedList) {
        triedList = true
        const models = await listModels(apiKey).catch(() => [] as string[])
        const next =
          models.find((m) => m === 'gemini-flash-latest') ??
          models.find((m) => /flash/.test(m) && !/lite|8b/.test(m)) ??
          models.find((m) => /flash/.test(m))
        if (next && !attempts.includes(next)) attempts.push(next)
      }
    }
  } catch (err) {
    if (input.signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
    if (controller.signal.aborted) {
      throw new AppError('AI_FAILED', 'Gemini took too long to answer. Try a shorter video or try again.')
    }
    throw new AppError('NETWORK', err instanceof Error ? err.message : undefined)
  } finally {
    window.clearTimeout(timeout)
    input.signal?.removeEventListener('abort', onAbort)
  }

  if (!res) throw new AppError('AI_FAILED', 'Gemini did not respond. Try again.')
  if (!res.ok) throw mapHttpError(res.status, await errorMessage(res))

  const data = (await res.json()) as {
    promptFeedback?: { blockReason?: string }
    candidates?: {
      finishReason?: string
      content?: { parts?: { text?: string }[] }
    }[]
  }

  if (data.promptFeedback?.blockReason) {
    throw new AppError('AI_FAILED', `Gemini blocked this video (${data.promptFeedback.blockReason}).`)
  }

  const candidate = data.candidates?.[0]
  const finish = candidate?.finishReason
  if (finish && !['STOP', 'MAX_TOKENS'].includes(finish)) {
    throw new AppError('AI_FAILED', `Gemini stopped early (${finish}). Try another video.`)
  }

  const text = (candidate?.content?.parts ?? []).map((part) => part.text ?? '').join('')
  if (!text.trim()) throw new AppError('AI_FAILED', 'Gemini returned an empty response. Try again.')

  let raw: unknown
  try {
    raw = JSON.parse(extractJson(text))
  } catch {
    throw new AppError('AI_FAILED', finish === 'MAX_TOKENS' ? 'The video is too long for one pass. Try a shorter video.' : 'Gemini did not return valid notes. Try again.')
  }

  return normalizeGeneratedNotes(raw, {
    videoId: input.videoId,
    title: input.videoTitle || 'YouTube video',
    channel: input.channel,
    durationSec: input.durationSec,
    language: input.language,
    style: input.style,
    mcqCount: input.mcqCount
  })
}
