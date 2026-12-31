import type { Subpath } from './model-types';

export const starSubpaths = (cx: number, cy: number, r: number): Subpath[] => [
  {
    closed: true,
    anchors: Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.45;
      return { point: { x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a) } };
    }),
  },
];
