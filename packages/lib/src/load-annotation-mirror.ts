import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  annotationMirrorSchema,
  MIRROR_PREFIX,
  type PdfAnnotation,
} from '@dockflow/lib/document/pdf';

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
