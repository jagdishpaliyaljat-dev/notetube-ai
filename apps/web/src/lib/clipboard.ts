export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export async function readClipboard(): Promise<string | null> {
  try {
    if (!navigator.clipboard?.readText) return null
    return await navigator.clipboard.readText()
  } catch {
    return null
  }
}

export type ShareResult = 'shared' | 'copied' | 'failed'

export async function shareContent(payload: { title: string; text: string; url?: string }): Promise<ShareResult> {
  try {
    if (navigator.share) {
      await navigator.share(payload)
      return 'shared'
    }
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    if (name === 'AbortError') return 'shared'
  }
  const ok = await copyText([payload.title, payload.text, payload.url].filter(Boolean).join('\n\n'))
  return ok ? 'copied' : 'failed'
}
