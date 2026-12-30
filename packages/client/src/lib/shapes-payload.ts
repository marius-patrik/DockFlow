import type { SlideClipboardPayload } from './slide-clipboard';
import type { SlideShape, SlideTheme } from './slide-model';

export function shapesPayload(shapes: SlideShape[], theme: SlideTheme): SlideClipboardPayload {
  return { kind: 'shapes', shapes: shapes.map((s) => ({ ...s })), theme: { ...theme } };
}
