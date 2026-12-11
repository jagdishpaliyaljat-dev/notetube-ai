# Legacy server prototype (unused)

This folder contains the earlier Supabase backend: schema, RLS, quota RPCs, Edge Functions
and the server-side PDF renderer.

**The app no longer uses it.** NoteTube AI is local-only: notes, attempts, settings and the
user's Gemini key stay on the device, and generation goes directly from the browser to
Google. Nothing here is imported by `apps/web`, and no deploy step is required.

It is kept only as a reference for the original multi-chunk pipeline. Do not reintroduce
cloud persistence without an explicit product decision.
