import type {
  AlignBounds,
  AlignMode,
  AlignTarget,
  DistributeAxis,
  DistributeBy,
} from './align-system';

export function alignCatalogue() {
  return {
    modes: ['left', 'centre-x', 'right', 'top', 'centre-y', 'bottom'] as AlignMode[],
    targets: ['selection', 'key-object', 'artboard'] as AlignTarget[],
    bounds: ['geometric', 'preview', 'glyph'] as AlignBounds[],
    distributeBy: ['centres', 'edges'] as DistributeBy[],
    axes: ['horizontal', 'vertical'] as DistributeAxis[],
  };
}
