import type { Paint, VectorDocument } from './model';
import { paintBaseColor } from './paint-base-color';
import { stripIds } from './selection-strip-ids';

export const paintKey = (doc: VectorDocument, paint: Paint): string =>
  paint.type === 'none'
    ? 'none'
    : `${paint.type}:${paintBaseColor(paint, doc.swatches) ?? JSON.stringify(stripIds(paint))}`;
