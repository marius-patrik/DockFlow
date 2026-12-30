import type { SelectionPaneRow } from '@dockflow/plugin-slide/functions/slide-drawing';
import { type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Selection pane rows: topmost shape first (PowerPoint order). */
export function selectionPaneRows(shapes: SlideShape[]): SelectionPaneRow[] {
  return [...shapes].reverse().map((s) => ({
    id: s.id,
    name: s.name || s.kind,
    kind: s.kind,
    geometry: s.geometry,
    hidden: s.hidden,
    locked: s.locked,
    groupId: s.groupId,
  }));
}
