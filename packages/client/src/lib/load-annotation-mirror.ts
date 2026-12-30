import {
  annotationMirrorSchema,
  MIRROR_PREFIX,
  type PdfAnnotation,
} from '@dockflow/plugin-document/functions/pdf';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function loadAnnotationMirror(fileKey: string): PdfAnnotation[] {
  try {
    const raw = readScopedMirror(MIRROR_PREFIX + fileKey);
    if (!raw) return [];
    const parsed = annotationMirrorSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch (error) {
    ignoreCaughtError(
      'load pdf annotation mirror',
      error,
      'unreadable stored data falls back to the empty value',
    );
    return [];
  }
}
