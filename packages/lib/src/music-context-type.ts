import type { MusicTargetKind } from '@dockflow/lib/music-shell';

/** Context-target type declared via ctxAttrs for each kind. */
export function musicContextType(kind: MusicTargetKind): string {
  return `music-${kind}`;
}
