import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Android wrapper for the Vite build.
 * The APK is a WebView shell around the same PWA in `apps/web/dist`.
 */
const config: CapacitorConfig = {
  appId: 'ai.notetube.app',
  appName: 'NoteTube AI',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#08080c'
  }
}

export default config
