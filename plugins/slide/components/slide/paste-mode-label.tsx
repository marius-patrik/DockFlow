import type { PasteMode } from '@/lib/slide-clipboard';
import { MODE_LABELS } from './SlideClipboardPane';

export function pasteModeLabel(mode: PasteMode): string {
  return MODE_LABELS[mode];
}
