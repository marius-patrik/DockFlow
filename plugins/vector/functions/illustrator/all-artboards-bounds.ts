import type { Rect } from './artboard-view';
import type { VectorDocument } from './model';

export const allArtboardsBounds = (doc: VectorDocument): Rect => ({
  x: Math.min(...doc.artboards.map((b) => b.x)),
  y: Math.min(...doc.artboards.map((b) => b.y)),
  width:
    Math.max(...doc.artboards.map((b) => b.x + b.width)) -
    Math.min(...doc.artboards.map((b) => b.x)),
  height:
    Math.max(...doc.artboards.map((b) => b.y + b.height)) -
    Math.min(...doc.artboards.map((b) => b.y)),
});
