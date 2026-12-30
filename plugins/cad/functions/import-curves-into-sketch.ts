import type { CadSketchEntity } from '../cad-types';
import { importUnitScale, parseDxf, parseSvg, scaleSketch } from './import';

/**
 * Import DXF/SVG curves into the active sketch (§3): existing
 * parsers, declared units scaled to mm, layers flattened with
 * names kept in the report.
 */
export function importCurvesIntoSketch(
  format: 'dxf' | 'svg',
  text: string,
): { entities: CadSketchEntity[]; layers: string[]; warnings: string[] } {
  const parsed = format === 'dxf' ? parseDxf(text) : parseSvg(text);
  const scaled = parsed.declaredUnit
    ? scaleSketch(parsed, importUnitScale(parsed.declaredUnit))
    : parsed;
  return {
    entities: scaled.layers.flatMap((layer) => layer.entities),
    layers: scaled.layers.map((layer) => layer.name),
    warnings: scaled.warnings,
  };
}
