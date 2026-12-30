/**
 * Document state localStorage mirror with zod-validated restore.
 * Split from document.ts: only the Document panel reads/writes the
 * mirror, so zod stays out of the shell chunk (perf budget).
 */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import type { DocumentStateData } from '../functions/document';

// localStorage mirror: instant restore / offline, Postgres is truth once
// the state query lands (same pattern as PDF annotations).
const MIRROR_PREFIX = 'dockflow-document-state:';

const documentMirrorSchema = z.object({
  mode: z.enum(['wysiwyg', 'typst', 'latex', 'markdown', 'pdf']),
  doc: z.unknown().nullable(),
  source: z.string().nullable(),
  pageSetup: z.object({
    paper: z.enum(['a4', 'us-letter', 'a5', 'a3']),
    marginCm: z.number(),
    fontFamily: z.string(),
    fontSizePt: z.number(),
    header: z.string(),
    footer: z.string(),
    pageNumbers: z.boolean(),
    // Header & Footer config (.agents/notes/requirements/document-header-footer.md);
    // normalised on restore, absent in older mirrors.
    headerFooter: z.unknown().optional(),
    // Design tab config (.agents/notes/requirements/document-design.md); normalised
    // on restore, absent in older mirrors.
    design: z.unknown().optional(),
  }),
  comments: z.array(
    z.object({
      id: z.string(),
      quote: z.string(),
      text: z.string(),
      author: z.string(),
      createdAt: z.string(),
      resolved: z.boolean(),
    }),
  ),
  styles: z.array(z.unknown()).max(200).optional().default([]),
  title: z.string(),
  updatedAt: z.string(),
});

export function loadDocumentMirror(fileKey: string): DocumentStateData | null {
  try {
    const raw = readScopedMirror(MIRROR_PREFIX + fileKey);
    if (!raw) return null;
    const parsed = documentMirrorSchema.safeParse(JSON.parse(raw));
    return parsed.success ? (parsed.data as DocumentStateData) : null;
  } catch (error) {
    ignoreCaughtError(
      'load document mirror',
      error,
      'unreadable stored data falls back to the empty value',
    );
    return null;
  }
}

export function saveDocumentMirror(fileKey: string, state: DocumentStateData): void {
  try {
    writeScopedMirror(MIRROR_PREFIX + fileKey, JSON.stringify(state));
  } catch {
    // Quota / private mode: mirror is best-effort.
  }
}
