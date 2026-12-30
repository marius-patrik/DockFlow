import type { CadDesign } from '../cad-types';

/**
 * Roll the timeline marker: only the first `timelineMarker` features
 * recompute; the rest report as rolled back. The stored document
 * keeps every feature — this truncates only the recompute copy.
 */
export function applyTimelineMarker(document: CadDesign): {
  document: CadDesign;
  rolledBackFeatureIds: string[];
} {
  if (document.timelineMarker === undefined) return { document, rolledBackFeatureIds: [] };
  const marker = Math.max(0, Math.min(document.timelineMarker, document.features.length));
  return {
    document: { ...document, features: document.features.slice(0, marker) },
    rolledBackFeatureIds: document.features.slice(marker).map((f) => f.id),
  };
}
