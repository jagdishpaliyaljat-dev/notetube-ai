# Testing

The app is local-only, so testing is deterministic: no server, no quota, no accounts.

## 1. Static checks

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

Expected:

- typecheck exits 0
- 22 Vitest tests pass (`youtube`, `format`, `api.mock`, `ai/schema`)
- Vite production build succeeds

## 2. Demo-mode checklist (no key)

```bash
pnpm dev
# http://localhost:5173
```

### First run

- [ ] Home opens without a login wall; header shows **On-device**.
- [ ] Hindi is the default UI; switching to English updates the copy instantly.
- [ ] No-key banner opens Profile → AI settings.
- [ ] The seeded demo note is visible in Library.

### Generation flow

- [ ] Paste a YouTube link → metadata card appears (demo video in demo mode).
- [ ] Start generation → Processing shows stages, progress and ETA.
- [ ] Cancel → confirmation sheet → Cancelled state with retry.
- [ ] Retry → job restarts.
- [ ] Job completes → note opens; notes, MCQs and summary render.
- [ ] Reload during a live job → job becomes a retryable error, not an endless spinner.

### Notes and practice

- [ ] Section timestamps open the YouTube player at the right second.
- [ ] Definitions, formulas, Yaad Rakho, Exam Tip and tables render when present.
- [ ] Q&A blocks show video questions and answers.
- [ ] MCQ practice: choose answers, see explanation, finish, see score.
- [ ] Retry wrong-only creates a new attempt; Library history updates.
- [ ] Search and language filters work; delete removes the note.

### Persistence

- [ ] Generate or edit data, close the tab, reopen → notes/attempts/settings persist.
- [ ] Profile stats match Library + attempts.
- [ ] **Erase all data** clears notes, attempts, jobs, settings and key, then reseeds
      nothing.

## 3. Live-mode checklist (own key)

Add a key in **Profile → AI settings** and tap **Test**.

- [ ] Test shows the number of Gemini models.
- [ ] Wrong key shows `API_KEY_INVALID`, not a generic error.
- [ ] Generate from a 5–15 minute lecture; verify:
  - headings have plausible timestamps
  - no invented formulas/numbers
  - Q&A only contains questions actually asked in the video
  - MCQs have 4 distinct options and 2-line explanations
- [ ] Try a long video (60+ min) and a Hindi lecture.
- [ ] Change model in Profile and generate again.
- [ ] Disable network mid-generation → clear network error.
- [ ] Remove the key → app returns to demo mode.

## 4. PDF checklist

Web:

- [ ] `/print/:id` shows the full handout, toolbar hidden in the print preview.
- [ ] Save as PDF produces A4 pages, page numbers, tick bullets, answer key.
- [ ] Devanagari text is shaped correctly (no broken conjuncts).
- [ ] Timestamp links work in the saved PDF (Chromium).

Android:

- [ ] Tapping **PDF** opens Android's print dialog (not a blank page).
- [ ] **Save as PDF** writes a file; open it in a PDF viewer.
- [ ] Check page size, margins, colors, Devanagari and answer key.
- [ ] Verify the print dialog does not leave the app in a frozen state.

## 5. Android build

Every push to `main` runs `.github/workflows/android.yml`. Confirm:

- [ ] workflow is green
- [ ] artifact `NoteTube-AI-debug-apk` downloads
- [ ] `versionCode` / `versionName` match `apps/web/android/app/build.gradle`
- [ ] install on a real phone (`adb install -r app-debug.apk`)
- [ ] data survives app restart; uninstall clears it
- [ ] native print plugin is registered (`MainActivity.onCreate`)
