import { Capacitor, registerPlugin } from '@capacitor/core'

interface NotePrintPlugin {
  print(options: { jobName?: string }): Promise<void>
}

const NotePrint = registerPlugin<NotePrintPlugin>('NotePrint')

/**
 * Opens the system print dialog. On Android this produces a real PDF via
 * "Save as PDF" (the WebView itself cannot call window.print). On the web the
 * browser print dialog is used.
 */
export async function savePdf(jobName = 'NoteTube AI — Notes'): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    document.body.classList.add('nt-printing')
    window.setTimeout(() => document.body.classList.remove('nt-printing'), 60_000)
    try {
      await NotePrint.print({ jobName })
    } catch (err) {
      document.body.classList.remove('nt-printing')
      throw err
    }
    return
  }
  window.print()
}
