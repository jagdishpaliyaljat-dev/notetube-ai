#!/usr/bin/env node
/**
 * Generates Android launcher + adaptive-icon foreground PNGs from the same
 * vector as the PWA icons. Run after `cap add android`:
 *
 *   node scripts/make-android-icons.mjs
 */
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { png, render } from './make-icons.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const res = join(root, 'apps/web/android/app/src/main/res')

if (!existsSync(res)) {
  console.error('Android project not found. Run `pnpm --filter @notetube/web exec cap add android` first.')
  process.exit(1)
}

// density, legacy launcher px, adaptive foreground px
const densities = [
  ['mdpi', 48, 108],
  ['hdpi', 72, 162],
  ['xhdpi', 96, 216],
  ['xxhdpi', 144, 324],
  ['xxxhdpi', 192, 432]
]

for (const [density, legacy, foreground] of densities) {
  const dir = join(res, `mipmap-${density}`)
  const icon = png(legacy, render(legacy))
  writeFileSync(join(dir, 'ic_launcher.png'), icon)
  writeFileSync(join(dir, 'ic_launcher_round.png'), icon)
  writeFileSync(
    join(dir, 'ic_launcher_foreground.png'),
    png(foreground, render(foreground, { glyphOnly: true }))
  )
  console.log('wrote', dir)
}
