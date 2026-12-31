import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import type { DiagramItem } from './diagram-item';
import { LOCAL_KEY } from './diagram-storage';

export function saveLocalDiagrams(diagrams: DiagramItem[], currentKey: string | null): void {
  try {
    writeScopedMirror(LOCAL_KEY, JSON.stringify({ diagrams, currentKey }));
  } catch {
    // storage blocked: server copy still persists when signed in
  }
}
