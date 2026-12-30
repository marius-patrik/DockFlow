import { MODE_LABELS } from '@dockflow/plugin-vector/components/illustrator/colour-panel-modes';
import type { PasteMode } from '../../functions/slide-clipboard';

export function pasteModeLabel(mode: PasteMode): string {
  return MODE_LABELS[mode];
}
