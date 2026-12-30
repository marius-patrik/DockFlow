import type { SlideClipboardPayload } from '@dockflow/plugin-slide/functions/slide-clipboard';
import { type SlideShape, type SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';

export function shapesPayload(shapes: SlideShape[], theme: SlideTheme): SlideClipboardPayload {
  return { kind: 'shapes', shapes: shapes.map((s) => ({ ...s })), theme: { ...theme } };
}
