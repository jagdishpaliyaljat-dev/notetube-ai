/** POST /pdf { notesId } → { url } (signed download of the rendered A4 PDF). */

import { AppError } from '../_shared/errors.ts';
import { authed, str } from '../_shared/handler.ts';
import { renderNotesPdf } from '../_shared/pdf.ts';
import { admin } from '../_shared/supabase.ts';
import type { NotesData } from '../_shared/types.ts';

const MAX_THUMB_BYTES = 2_500_000;

async function fetchThumbnail(url: string | undefined): Promise<Uint8Array | null> {
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8_000),
      headers: { Accept: 'image/jpeg,image/png;q=0.9' }
    });
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') ?? '').toLowerCase();
    if (!type.includes('jpeg') && !type.includes('jpg') && !type.includes('png')) return null;
    const body = new Uint8Array(await res.arrayBuffer());
    return body.length > 0 && body.length <= MAX_THUMB_BYTES ? body : null;
  } catch {
    return null;
  }
}

function safeName(title: string): string {
  return (
    title
      .replace(/[^\w\u0900-\u097f -]+/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'notetube-notes'
  );
}

Deno.serve(
  authed(async ({ body, user }) => {
    const notesId = str(body.notesId, 64);
    if (!notesId) throw new AppError('UNKNOWN', 'Notes id is missing');

    const { data, error } = await admin()
      .from('notes')
      .select('id, content, updated_at')
      .eq('id', notesId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw new AppError('UNKNOWN', error.message);
    if (!data) throw new AppError('UNKNOWN', 'Notes not found');

    const notes = data.content as NotesData;
    if (!notes?.sections?.length) throw new AppError('PDF_FAILED', 'Notes content is incomplete');

    const stamp = Date.parse(String(data.updated_at ?? '')) || Date.now();
    const path = `${user.id}/${notesId}-${stamp}.pdf`;
    const fileName = `${safeName(notes.title)}.pdf`;

    // Reuse a previously rendered file for this exact notes revision.
    const cached = await admin().storage.from('pdfs').createSignedUrl(path, 60 * 60, {
      download: fileName
    });
    if (cached.data?.signedUrl) return { url: cached.data.signedUrl };

    const thumbnail = await fetchThumbnail(notes.thumbnail);
    let pdf: Uint8Array;
    try {
      pdf = await renderNotesPdf({ notes, thumbnail });
    } catch (err) {
      console.error('pdf render failed', err instanceof Error ? err.message : err);
      throw new AppError('PDF_FAILED', 'Could not render the PDF — try the print version');
    }

    const upload = await admin().storage.from('pdfs').upload(path, pdf, {
      contentType: 'application/pdf',
      cacheControl: '3600',
      upsert: true
    });
    if (upload.error) throw new AppError('PDF_FAILED', `Could not store the PDF: ${upload.error.message}`);

    const signed = await admin().storage.from('pdfs').createSignedUrl(path, 60 * 60, {
      download: fileName
    });
    if (signed.error || !signed.data?.signedUrl) {
      throw new AppError('PDF_FAILED', 'Could not create a download link');
    }
    return { url: signed.data.signedUrl };
  })
);
