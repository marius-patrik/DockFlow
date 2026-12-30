import type { SlideMaster, SlideShape } from '../slide-model';

export function masterGraphicShapes(master: SlideMaster): SlideShape[] {
  return master.shapes.map((s) => ({
    ...structuredClone(s),
    id: `master-${master.id}-${s.id}`,
    backgroundGraphic: true,
  }));
}
