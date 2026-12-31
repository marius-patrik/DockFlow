import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { NewDocumentSpec } from './lifecycle';
import { createDocument, type VectorDocument } from './model';
import { normalizeNewDocumentSpec } from './normalize-new-document-spec';
import { unitToPoints } from './unit-to-points';

/** Build the document: artboards laid out in the requested grid. */
export function createFromSpec(input: PartialUndefined<NewDocumentSpec>): VectorDocument {
  const spec = normalizeNewDocumentSpec(input);
  let width = unitToPoints(spec.width, spec.unit);
  let height = unitToPoints(spec.height, spec.unit);
  if (spec.orientation === 'landscape' && width < height) [width, height] = [height, width];
  if (spec.orientation === 'portrait' && height < width) [width, height] = [height, width];
  const doc = createDocument(spec.name);
  doc.colorMode = spec.colorMode;
  doc.bleed = spec.bleed;
  doc.rasterEffectsResolution = spec.rasterEffectsResolution;
  doc.metadata.title = spec.name;
  const columns = spec.columns > 0 ? spec.columns : spec.artboardCount;
  doc.artboards = Array.from({ length: spec.artboardCount }, (_, index) => ({
    id: `artboard-${index + 1}`,
    name: `Artboard ${index + 1}`,
    x: (index % columns) * (width + spec.spacing),
    y: Math.floor(index / columns) * (height + spec.spacing),
    width,
    height,
  }));
  doc.activeArtboardId = doc.artboards[0]?.id ?? 'artboard-1';
  doc.viewPrefs.outlinePreview = spec.previewMode === 'outline';
  doc.viewPrefs.trimView = spec.previewMode === 'overprint';
  doc.viewPrefs.snapToPixel = spec.previewMode === 'pixel';
  doc.viewPrefs.rulerUnit = spec.unit === 'ft-in' || spec.unit === 'pica' ? 'pt' : spec.unit;
  return doc;
}
