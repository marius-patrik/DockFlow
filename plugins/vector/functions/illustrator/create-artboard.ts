import { allArtboardPresets } from './all-artboard-presets';
import type { Rect } from './artboard-view';
import { type Artboard, newId, type VectorDocument } from './model';
import { MAX_ARTBOARDS } from './structure';
import { cloneDoc } from './structure-clone-doc';

/** Create by drag rect or preset click (placed right of existing boards). */
export function createArtboard(
  doc: VectorDocument,
  spec: { rect?: Rect | undefined; preset?: string | undefined; name?: string | undefined },
): VectorDocument {
  if (doc.artboards.length >= MAX_ARTBOARDS) return doc;
  const preset = allArtboardPresets(doc).find((p) => p.name === spec.preset);
  const next = cloneDoc(doc);
  const gap = 40;
  const rect: Rect = spec.rect
    ? {
        x: Math.min(spec.rect.x, spec.rect.x + spec.rect.width),
        y: Math.min(spec.rect.y, spec.rect.y + spec.rect.height),
        width: Math.max(1, Math.abs(spec.rect.width)),
        height: Math.max(1, Math.abs(spec.rect.height)),
      }
    : {
        x: Math.max(...next.artboards.map((b) => b.x + b.width)) + gap,
        y: next.artboards[0]?.y ?? 0,
        width: preset?.width ?? 800,
        height: preset?.height ?? 600,
      };
  const board: Artboard = {
    id: newId('artboard'),
    ...rect,
    name: spec.name ?? `Artboard ${next.artboards.length + 1}`,
    preset: spec.preset,
  };
  next.artboards.push(board);
  next.activeArtboardId = board.id;
  return next;
}
