import { nodeSubpaths, type VectorDocument } from '../model';
import { walk } from './walk';

/** File-info statistics (§1): objects, paths, anchor points, text, fonts. */
export function documentStatistics(doc: VectorDocument): Record<string, number | string[]> {
  let objects = 0;
  let paths = 0;
  let points = 0;
  let textObjects = 0;
  let groups = 0;
  const fonts = new Set<string>();
  walk(doc.nodes, (node) => {
    objects += 1;
    if (node.kind === 'group') groups += 1;
    if (node.kind === 'text') {
      textObjects += 1;
      fonts.add(node.character?.fontFamily ?? 'Noto Sans');
    }
    if (node.kind !== 'group' && node.kind !== 'symbol') {
      paths += nodeSubpaths(node).length;
      points += nodeSubpaths(node).reduce((sum, sp) => sum + sp.anchors.length, 0);
    }
  });
  return {
    objects,
    groups,
    paths,
    anchorPoints: points,
    textObjects,
    artboards: doc.artboards.length,
    swatches: doc.swatches.length,
    symbols: doc.symbols.length,
    brushes: doc.brushes.length,
    fonts: [...fonts],
  };
}
