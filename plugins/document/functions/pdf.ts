import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';
import { z } from 'zod';
import type { RouterOutputs } from './trpc';

export type PdfSource =
  | { kind: 'path'; path: string }
  | { kind: 'url'; url: string }
  | { kind: 'file'; name: string; data: ArrayBuffer };

export const OPEN_PDF_EVENT = 'dockflow:open-pdf';

export type PdfAnnotation = RouterOutputs['pdf']['annotations']['list'][number];

export type PdfRect = PdfAnnotation['rects'][number];

export const PDF_HIGHLIGHT_COLORS: Record<string, string> = {
  yellow: 'rgba(250, 204, 21, 0.45)',
  green: 'rgba(74, 222, 128, 0.45)',
  blue: 'rgba(96, 165, 250, 0.45)',
  pink: 'rgba(244, 114, 182, 0.45)',
  orange: 'rgba(251, 146, 60, 0.45)',
};

// the source of truth once the list query lands.
export const MIRROR_PREFIX = 'dockflow-pdf-annotations:';

export const annotationMirrorSchema = z.array(
  z.object({
    id: z.number(),
    fileKey: z.string(),
    page: z.number(),
    type: z.enum(['highlight', 'note']),
    rects: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })),
    rotation: z.number(),
    color: z.string(),
    text: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
);

export type PdfCommandAction =
  | 'search'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'rotate'
  | 'highlight'
  | 'note'
  | 'next-page'
  | 'prev-page'
  | 'presentation';

export const commandHandlers = new Map<string, (action: PdfCommandAction) => void>();
