import { type SmartGuide, smartGuides } from './drawing';
import type { Vec, VectorDocument } from './model';
import { pathIntersections } from './path-intersections';
import { projectOnTangent } from './project-on-tangent';
import { tangentHints } from './tangent-hints';

/**
 * Complete Smart Guides: alignment/centre/anchor (slice 14) plus
 * intersection points and tangent lines near the cursor. Diagonal
 * guides carry explicit from/to endpoints for the overlay.
 */
export function smartGuidesComplete(doc: VectorDocument, point: Vec, tolerance = 6): SmartGuide[] {
  const guides = smartGuides(doc, point, tolerance);
  for (const hit of pathIntersections(doc, point, tolerance)) {
    guides.push({
      orientation: 'vertical',
      position: hit.point.x,
      kind: 'intersection',
      label: hit.label,
      point: hit.point,
      from: { x: hit.point.x, y: hit.point.y - tolerance * 3 },
      to: { x: hit.point.x, y: hit.point.y + tolerance * 3 },
    });
  }
  for (const hint of tangentHints(doc)) {
    const projected = projectOnTangent(hint, point);
    if (projected.distance > tolerance || Math.abs(projected.along) < tolerance) continue;
    const reach = Math.abs(projected.along) + tolerance * 2;
    const sign = projected.along >= 0 ? 1 : -1;
    guides.push({
      orientation:
        Math.abs(hint.direction.x) >= Math.abs(hint.direction.y) ? 'horizontal' : 'vertical',
      position: projected.point.y,
      kind: 'tangent',
      label: hint.label,
      point: projected.point,
      from: hint.anchor,
      to: {
        x: hint.anchor.x + hint.direction.x * reach * sign,
        y: hint.anchor.y + hint.direction.y * reach * sign,
      },
    });
    if (guides.length >= 16) break;
  }
  return guides.slice(0, 16);
}
