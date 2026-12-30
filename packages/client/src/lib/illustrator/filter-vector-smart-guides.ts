import type { SmartGuide } from './drawing';
import type { VectorPreferences } from './workspace';

/** One smart guide resolved for display: the guide plus its label. */
export interface VectorSmartGuideDisplay {
  guide: SmartGuide;
  /** Label text to render beside the guide, or null when labels are off. */
  label: string | null;
}

/**
 * Smart Guides sub-preferences (parity §23) applied to the guides the
 * canvas computed. Every toggle that has a guide kind to act on drives
 * the result: the master switch and the transform-tool toggle gate the
 * whole set, object highlighting gates edge/centre guides, construction
 * guides gate tangent/intersection guides, the label toggles compose
 * each guide's label (anchor/path labels for anchor, intersection and
 * tangent guides; measurement labels append the hover distance in pt).
 * Stock values show every guide with its name and measurement.
 * Spacing and glyph guides have no generated guide kind yet, so those
 * two toggles remain unwired rather than pretending to filter.
 */
export function filterVectorSmartGuides(
  prefs: VectorPreferences,
  tool: string,
  guides: readonly SmartGuide[],
  hover: { x: number; y: number },
): VectorSmartGuideDisplay[] {
  const sg = prefs.guidesGrid;
  if (!sg.smartGuides || (tool === 'free-transform' && !sg.transformToolGuides)) return [];
  const kindEnabled: Record<SmartGuide['kind'], boolean> = {
    edge: sg.objectHighlighting,
    centre: sg.objectHighlighting,
    anchor: true,
    intersection: sg.constructionGuides,
    tangent: sg.constructionGuides,
  };
  const pathKinds = new Set<SmartGuide['kind']>(['anchor', 'intersection', 'tangent']);
  return guides
    .filter((guide) => kindEnabled[guide.kind])
    .map((guide) => {
      const parts: string[] = [];
      if (sg.smartGuideLabels && (!pathKinds.has(guide.kind) || sg.anchorPathLabels))
        parts.push(guide.label);
      if (sg.measurementLabels) {
        const distance = guide.point
          ? Math.hypot(guide.point.x - hover.x, guide.point.y - hover.y)
          : Math.abs(guide.position - (guide.orientation === 'vertical' ? hover.x : hover.y));
        const rounded = Math.round(distance * 10) / 10;
        if (Number.isFinite(rounded))
          parts.push(`${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} pt`);
      }
      return { guide, label: parts.length > 0 ? parts.join(' · ') : null };
    });
}
