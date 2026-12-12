import { errorMessages, t } from './i18n'
import { toAppError, type UiLang } from './types'

export function errorText(ui: UiLang, err: unknown): string {
  const appErr = toAppError(err)
  if (appErr.message.includes('BUNDLED_LIMIT')) {
    return ui === 'hi'
      ? 'आज की बिल्ट-इन फ्री लिमिट पूरी हो गई है। आगे के लिए Profile में अपनी Gemini key जोड़ें।'
      : "Today's built-in free limit is over. Add your own Gemini key in Profile to continue."
  }
  return errorMessages[ui][appErr.code] ?? t(ui, 'common.error')
}

export function isErrorCode(err: unknown, code: string): boolean {
  return toAppError(err).code === code
}
