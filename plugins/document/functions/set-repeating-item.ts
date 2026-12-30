import type { ContentControl } from './content-controls';
import { normalizeContentControl } from './normalize-content-control';

export function setRepeatingItem(
  control: ContentControl,
  index: number,
  value: string,
): ContentControl {
  const next = normalizeContentControl(control);
  if (index >= 0 && index < next.items.length) next.items[index] = value.slice(0, 10_000);
  return next;
}
