export function defaultPathPoints(kind: string): { x: number; y: number }[] {
  const ring = (n: number, r: number, phase = -Math.PI / 2) =>
    Array.from({ length: n }, (_, i) => {
      const a = phase + (i / n) * Math.PI * 2;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
  switch (kind) {
    case 'path-line-down':
      return [
        { x: 0, y: 0 },
        { x: 0, y: 2 },
      ];
    case 'path-line-right':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
      ];
    case 'path-line-diagonal':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 2 },
      ];
    case 'path-arc-down':
      return [
        { x: 0, y: 0 },
        { x: 1, y: 1.4 },
        { x: 2, y: 0 },
      ];
    case 'path-arc-left':
      return [
        { x: 0, y: 0 },
        { x: -1.4, y: 1 },
        { x: 0, y: 2 },
      ];
    case 'path-arc-right':
      return [
        { x: 0, y: 0 },
        { x: 1.4, y: 1 },
        { x: 0, y: 2 },
      ];
    case 'path-arc-up':
      return [
        { x: 0, y: 0 },
        { x: 1, y: -1.4 },
        { x: 2, y: 0 },
      ];
    case 'path-turn-down':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 2 },
      ];
    case 'path-turn-right':
      return [
        { x: 0, y: 0 },
        { x: 0, y: 2 },
        { x: 2, y: 2 },
      ];
    case 'path-turn-up':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: -2 },
      ];
    case 'path-circle':
      return ring(12, 1.2);
    case 'path-square':
      return [
        { x: -1, y: -1 },
        { x: 1, y: -1 },
        { x: 1, y: 1 },
        { x: -1, y: 1 },
      ];
    case 'path-trapezoid':
      return [
        { x: -0.6, y: -1 },
        { x: 0.6, y: -1 },
        { x: 1.2, y: 1 },
        { x: -1.2, y: 1 },
      ];
    case 'path-heart':
      return ring(16, 1.1).map((p) => ({ x: p.x, y: p.y - Math.abs(p.x) * 0.35 }));
    case 'path-diamond':
      return [
        { x: 0, y: -1.4 },
        { x: 1, y: 0 },
        { x: 0, y: 1.4 },
        { x: -1, y: 0 },
      ];
    case 'path-hexagon':
      return ring(6, 1.2);
    case 'path-pentagon':
      return ring(5, 1.2);
    case 'path-star':
      return Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 === 0 ? 1.3 : 0.55;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r };
      });
    case 'path-loop':
      return ring(10, 0.9);
    case 'path-figure-8':
      return Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return { x: Math.sin(a) * 1.4, y: Math.sin(a) * Math.cos(a) * 1.6 };
      });
    default:
      return [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { x: 2, y: 0 },
      ];
  }
}
