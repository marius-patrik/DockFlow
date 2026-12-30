import { MIRROR_PREFIX, type PdfAnnotation } from '@dockflow/plugin-document/functions/pdf';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';

export function saveAnnotationMirror(fileKey: string, annotations: PdfAnnotation[]): void {
  try {
    writeScopedMirror(MIRROR_PREFIX + fileKey, JSON.stringify(annotations));
  } catch {
    // Quota / private mode: mirror is best-effort.
  }
}
