import type { PasteMode } from '@dockflow/plugin-slide/functions/slide-clipboard';
import { MODE_LABELS } from './SlideClipboardPane';

export function pasteModeLabel(mode: PasteMode): string {
  return MODE_LABELS[mode];
}
