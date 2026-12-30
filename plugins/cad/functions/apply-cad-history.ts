import type { CadDesign } from '../cad-types';
import { applyActiveConfiguration } from './apply-active-configuration';
import { applyTimelineMarker } from './apply-timeline-marker';
import type { CadHistoryReport } from './history';

/** Configuration + marker, the history half of the recompute pipeline. */
export function applyCadHistory(document: CadDesign): CadHistoryReport {
  const configured = applyActiveConfiguration(document);
  const marked = applyTimelineMarker(configured.document);
  return {
    document: marked.document,
    warnings: configured.warnings,
    rolledBackFeatureIds: marked.rolledBackFeatureIds,
  };
}
