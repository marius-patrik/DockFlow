import type { ContentControl } from './content-controls';
import { normalizeContentControl } from './normalize-content-control';

export function removeRepeatingItem(control: ContentControl, index: number): ContentControl {
  const next = normalizeContentControl(control);
  next.items = next.items.filter((_, i) => i !== index);
  return next;
}
