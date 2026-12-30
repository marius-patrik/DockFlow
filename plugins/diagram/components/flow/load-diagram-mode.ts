import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
/** Persisted diagram editor mode; visual is the default. */
export function loadDiagramMode(): 'visual' | 'code' {
  return readScopedMirror('dockflow-diagram-mode') === 'code' ? 'code' : 'visual';
}
