import { type FunnelGroup, type FunnelRow, funnelPoints } from './funnel-data';

export type Dot = { x: number; y: number; lane: number; alpha: number; radius: number };
export type Strand = { start: number; end: number; breadth: number; lane: number };
export type Scene = { dots: Map<string, Dot>; strands: Strand[] };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// A tight bundle at the entrance, curving out into separate combs at the labels.
export function centre(s: Strand, x: number) {
  const t = ease((x - 0.09) / 0.84);
  return mix(s.start, s.end, t);
}

export function funnelLayout(rows: readonly FunnelRow[], groups: FunnelGroup[]): Scene {
  const points = funnelPoints(rows, groups);
  const dots = new Map<string, Dot>();
  const sum = groups.reduce((n, row) => n + Math.sqrt(row.count), 0) || 1;
  let offset = 0;
  const strands = groups.map((g, lane) => {
    const fraction = Math.sqrt(g.count) / sum;
    const start = 0.5 + (offset + fraction / 2 - 0.5) * 0.41;
    offset += fraction;
    return { start, end: (lane + 0.5) / groups.length, breadth: fraction, lane };
  });
  for (const [key, { lane, index, size }] of points) {
    const strand = strands[lane];
    // Stagger adjacent rows to avoid stripes in the densely packed entrance.
    const lines = Math.max(1, Math.round(Math.sqrt(size / 4.5)));
    const line = index % lines;
    const columns = Math.ceil((size - line) / lines);
    const u = (Math.floor(index / lines) + 0.5 + 0.24 * Math.sin(line * 9.1)) / columns;
    const depth = (line + 0.5) / lines - 0.5;
    const flutter = Math.sin(index * 1.77) * Math.sin(u * Math.PI);
    const opening = ease((u - 0.13) / 0.76);
    const spread = mix(
      strand.breadth * 0.38,
      Math.min(0.75 / groups.length, strand.breadth * 0.71),
      opening,
    );
    const waist = 1 - 0.36 * Math.sin(Math.PI * u);
    const x = 0.02 + u * 0.96;
    const y = centre(strand, u) + depth * spread * waist + flutter * 0.002;
    dots.set(key, {
      x,
      y,
      lane,
      alpha: 1 - 0.72 * Math.abs(depth) + 0.07 * flutter,
      radius: size < 25 ? 2.35 : 1.5 + 0.13 * flutter,
    });
  }
  return { dots, strands };
}

export function hitLane(scene: Scene, x: number, y: number) {
  let closest = -1,
    distance = Infinity;
  for (const s of scene.strands) {
    const gap = Math.abs(centre(s, (x - 0.02) / 0.96) - y);
    if (gap < distance && s.breadth) {
      distance = gap;
      closest = s.lane;
    }
  }
  return distance < 0.5 / Math.max(1, scene.strands.length) ? closest : -1;
}
