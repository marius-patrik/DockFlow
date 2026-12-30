import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { MIRROR_PREFIX, type PdfAnnotation } from '@dockflow/plugin-document/functions/pdf';

export function saveAnnotationMirror(fileKey: string, annotations: PdfAnnotation[]): void {
  try {
    writeScopedMirror(MIRROR_PREFIX + fileKey, JSON.stringify(annotations));
  } catch {
    // Quota / private mode: mirror is best-effort.
  }
}
