import { newId, type Swatch, type VectorDocument } from '../model';
import { tintHex } from '../tint-hex';
import { clamp } from './clamp';

/** Create a tint swatch of a global/spot parent. */
export function createTintSwatch(
  doc: VectorDocument,
  parentId: string,
  tint: number,
): { document: VectorDocument; swatch: Swatch | null } {
  const parent = doc.swatches.find((s) => s.id === parentId);
  if (!parent || parent.kind === 'gradient' || parent.kind === 'pattern')
    return { document: doc, swatch: null };
  const clamped = clamp(tint, 0, 100);
  const swatch: Swatch = {
    id: newId('swatch'),
    name: `${parent.name} ${Math.round(clamped)}%`,
    color: tintHex(parent.color, clamped),
    kind: parent.kind,
    global: true,
    tintOf: parent.id,
    tint: clamped,
    ...(parent.group ? { group: parent.group } : {}),
  };
  return { document: { ...doc, swatches: [...doc.swatches, swatch] }, swatch };
}
