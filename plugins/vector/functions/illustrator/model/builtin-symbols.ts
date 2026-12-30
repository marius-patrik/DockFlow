import { circleSubpaths } from './circle-subpaths';
import { fillItem } from './fill-item';
import { newId, type SymbolDef, type VectorNode } from './model-entities';
import type { Subpath } from './model-types';
import { solidPaint } from './solid-paint';
import { starSubpaths } from './star-subpaths';

/** Built-in symbol libraries (§12). */
export function builtinSymbols(): SymbolDef[] {
  const node = (name: string, subpaths: Subpath[], color: string): VectorNode => ({
    kind: 'path',
    id: newId('symbol-node'),
    name,
    subpaths,
    appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
    visible: true,
    locked: false,
  });
  return [
    {
      id: 'symbol-star',
      name: 'Star',
      kind: 'dynamic',
      exportType: 'graphic',
      registration: 4,
      builtin: true,
      library: 'Decorative',
      nodes: [node('Star', starSubpaths(50, 50, 48), '#f08c00')],
    },
    {
      id: 'symbol-badge',
      name: 'Badge',
      kind: 'static',
      exportType: 'graphic',
      registration: 4,
      builtin: true,
      library: 'Decorative',
      nodes: [
        node('Badge ring', circleSubpaths(50, 50, 48), '#1971c2'),
        node('Badge centre', circleSubpaths(50, 50, 30), '#ffffff'),
        node('Badge star', starSubpaths(50, 50, 24), '#1971c2'),
      ],
    },
    {
      id: 'symbol-arrow',
      name: 'Arrow',
      kind: 'dynamic',
      exportType: 'graphic',
      registration: 3,
      builtin: true,
      library: 'Arrows',
      sliceGuides: { left: 12, right: 28, top: 10, bottom: 10 },
      nodes: [
        node(
          'Arrow',
          [
            {
              closed: true,
              anchors: [
                { point: { x: 0, y: 35 } },
                { point: { x: 62, y: 35 } },
                { point: { x: 62, y: 15 } },
                { point: { x: 100, y: 50 } },
                { point: { x: 62, y: 85 } },
                { point: { x: 62, y: 65 } },
                { point: { x: 0, y: 65 } },
              ],
            },
          ],
          '#2f9e44',
        ),
      ],
    },
  ];
}
