import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
/** Persist the diagram editor mode (best-effort). */
export function storeDiagramMode(mode: 'visual' | 'code'): void {
  writeScopedMirror('dockflow-diagram-mode', mode);
}
