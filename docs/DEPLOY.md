# Deploy

NoteTube AI has no backend. A deploy is a static build plus, optionally, an Android APK.
There are no server secrets and no database migration step.

## 1. Web / PWA

```bash
pnpm install --frozen-lockfile
pnpm build
# output: apps/web/dist
```

Host `apps/web/dist` on any static host. The app works with no environment variables.

Recommendations:

- **HTTPS only** (needed for IndexedDB persistence, clipboard and the service worker).
- Cache hashed `/assets/*` immutably; serve `index.html` with `no-cache`.
- The service worker (`public/sw.js`) caches the app shell for offline reading of saved
  notes. It never caches Gemini or YouTube requests.
- Do not add a `Content-Security-Policy` that blocks
  `https://generativelanguage.googleapis.com`; generation is a direct browser request.

### Cloudflare Pages

| Setting | Value |
| --- | --- |
| Build command | `pnpm build` |
| Output directory | `apps/web/dist` |
| Node version | 24 |
| Env vars | none |

### Netlify / Vercel

Same build command and output directory. Add an SPA rewrite so `/notes/:id`, `/practice/:id`
and `/print/:id` resolve to `index.html`.

## 2. Android APK

`.github/workflows/android.yml` builds a debug APK on every push to `main` and uploads it as
the `NoteTube-AI-debug-apk` artifact. JDK 21 + Android SDK 37 are required, which is why the
build runs in Actions rather than on a phone.

Release steps:

1. Bump the version in **both** places:
   - `apps/web/package.json` (`version`)
   - `apps/web/android/app/build.gradle` (`versionCode` + 1, `versionName`)
2. Push to `main`; wait for the workflow.
3. Download the artifact and install it:

   ```bash
   adb install -r app-debug.apk
   ```

4. Attach the APK to the GitHub release.

The debug APK is sideloadable, not Play Store-signed. If you later need a store build, add a
signing keystore to CI secrets and a `bundleRelease` step; never commit the keystore.

## 3. Data and privacy

- There is no data migration, backup or sync. Notes and keys stay in the WebView's
  IndexedDB / localStorage on each device.
- Uninstalling the app or clearing app storage deletes everything.
- The Gemini key is entered by the user at runtime; it is never baked into the build.
- Verify before release: `grep -r "AQ\." apps/web/dist` should not find a real key.

## 4. Rollback

- Web: redeploy the previous `dist` (or revert the commit and rebuild).
- Android: reinstall the previous APK with `adb install -r`. Local data survives an
  in-place downgrade only if the storage schema is unchanged; keep `localdb` keys stable.
- Because there is no server, there is no backend rollback.

## 5. Legacy Supabase folder

`supabase/` is the earlier server prototype. It is not deployed and the app does not call
it. Leave it for reference or remove it in a separate cleanup commit; deploying it is not
required for any feature.
