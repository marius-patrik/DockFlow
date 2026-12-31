import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function oleVerdict(shape: SlideShape): { ok: boolean; note: string } {
  if (!shape.oleProgram && !shape.oleSource) return { ok: false, note: 'No OLE object recorded.' };
  return {
    ok: true,
    note: 'Recorded only — OLE objects are never executed in Dockflow (security).',
  };
}
