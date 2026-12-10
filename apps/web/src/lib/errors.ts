import { errorMessages, t } from './i18n'
import { toAppError, type UiLang } from './types'

export function errorText(ui: UiLang, err: unknown): string {
  const appErr = toAppError(err)
  return errorMessages[ui][appErr.code] ?? t(ui, 'common.error')
}

export function isErrorCode(err: unknown, code: string): boolean {
  return toAppError(err).code === code
}
