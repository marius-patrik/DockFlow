import { applyTransformSpec } from './apply-transform-spec';
import { boundsOf } from './bounds-of';
import { identityTransform } from './identity-transform';
import type { VectorDocument } from './model';
import type { TransformSpec } from './selection-transform';

/**
 * Transform panel numeric entry: X/Y/W/H/rotation/shear with a 3×3
 * reference point (0 = top-left … 8 = bottom-right).
 */
export function setSelectionTransform(
  doc: VectorDocument,
  ids: string[],
  values: {
    x?: number | undefined;
    y?: number | undefined;
    width?: number | undefined;
    height?: number | undefined;
    rotation?: number | undefined;
    shear?: number | undefined;
  },
  referencePoint = 0,
): { document: VectorDocument; nodeIds: string[] } {
  const targets = doc.nodes.filter((n) => ids.includes(n.id));
  const bounds = boundsOf(targets, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric');
  if (!bounds) return { document: doc, nodeIds: [] };
  const col = referencePoint % 3;
  const row = Math.floor(referencePoint / 3);
  const ref = {
    x: bounds.x + (bounds.width * col) / 2,
    y: bounds.y + (bounds.height * row) / 2,
  };
  const scaleX = values.width !== undefined && bounds.width ? values.width / bounds.width : 1;
  const scaleY = values.height !== undefined && bounds.height ? values.height / bounds.height : 1;
  const spec: TransformSpec = {
    ...identityTransform(),
    scaleX,
    scaleY,
    rotation: values.rotation ?? 0,
    shear: values.shear ?? 0,
    dx: (values.x ?? ref.x) - ref.x,
    dy: (values.y ?? ref.y) - ref.y,
  };
  // Keep the reference point fixed under scaling about the centre.
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  spec.dx += ref.x - (centre.x + (ref.x - centre.x) * scaleX);
  spec.dy += ref.y - (centre.y + (ref.y - centre.y) * scaleY);
  return applyTransformSpec(doc, ids, spec);
}
