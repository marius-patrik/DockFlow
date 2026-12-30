import { artworkOf } from './artwork-of';
import { circleSubpaths } from './circle-subpaths';
import { defaultBrush } from './default-brush';
import type { BrushDef } from './model-entities';
import type { BrushKind } from './model-types';
import { starSubpaths } from './star-subpaths';

/** Built-in brush libraries (§11): artistic, borders, decorative. */
export function builtinBrushes(): BrushDef[] {
  const mk = (kind: BrushKind, name: string, library: string, patch: Partial<BrushDef>) => ({
    ...defaultBrush(kind, name),
    id: `brush-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    builtin: true,
    library,
    ...patch,
  });
  return [
    mk('calligraphic', 'Calligraphic 6pt', 'Artistic', { diameter: 6, angle: 45, roundness: 20 }),
    mk('calligraphic', 'Calligraphic 18pt', 'Artistic', { diameter: 18, angle: 30, roundness: 35 }),
    mk('bristle', 'Bristle Round', 'Artistic', { diameter: 24, density: 70 }),
    mk('bristle', 'Bristle Fan', 'Artistic', {
      diameter: 32,
      bristleShape: 'fan',
      density: 45,
      paintOpacity: 65,
    }),
    mk('scatter', 'Scatter Stars', 'Decorative', {
      artwork: artworkOf(starSubpaths(10, 10, 10), '#f08c00'),
      spacing: 160,
      scatter: 60,
      variation: 'random',
    }),
    mk('scatter', 'Scatter Dots', 'Decorative', {
      artwork: artworkOf(circleSubpaths(6, 6, 6), '#1971c2'),
      spacing: 140,
    }),
    mk('art', 'Art Arrow', 'Decorative', {
      artwork: artworkOf(
        [
          {
            closed: true,
            anchors: [
              { point: { x: 0, y: 8 } },
              { point: { x: 44, y: 8 } },
              { point: { x: 44, y: 2 } },
              { point: { x: 60, y: 12 } },
              { point: { x: 44, y: 22 } },
              { point: { x: 44, y: 16 } },
              { point: { x: 0, y: 16 } },
            ],
          },
        ],
        '#2f9e44',
      ),
    }),
    mk('pattern', 'Pattern Diamonds', 'Borders', {
      artwork: artworkOf(
        [
          {
            closed: true,
            anchors: [
              { point: { x: 10, y: 0 } },
              { point: { x: 20, y: 10 } },
              { point: { x: 10, y: 20 } },
              { point: { x: 0, y: 10 } },
            ],
          },
        ],
        '#7048e8',
      ),
      cornerArtwork: artworkOf(circleSubpaths(10, 10, 7), '#7048e8'),
      startArtwork: artworkOf(circleSubpaths(6, 10, 6), '#e64980'),
      endArtwork: artworkOf(circleSubpaths(6, 10, 6), '#e64980'),
    }),
    mk('pattern', 'Pattern Dots Border', 'Borders', {
      artwork: artworkOf(circleSubpaths(8, 8, 8), '#1c1c1e'),
      fit: 'add-space',
    }),
  ];
}
