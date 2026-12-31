import { type ContentControl, MAX_ITEMS } from './content-controls';
import { normalizeContentControl } from './normalize-content-control';

export function addRepeatingItem(
  control: ContentControl,
  value = '',
  index?: number,
): ContentControl {
  const next = normalizeContentControl(control);
  const at =
    index === undefined ? next.items.length : Math.max(0, Math.min(index, next.items.length));
  next.items = [...next.items.slice(0, at), value.slice(0, 10_000), ...next.items.slice(at)].slice(
    0,
    MAX_ITEMS,
  );
  return next;
}
