import type { ImpactData } from './impact-data';
import type { grainLayer } from './impact-grains';

export type ImpactFrame = {
  width: number;
  height: number;
  phase: number;
  samples: number;
  speed: number;
  cursor: number;
  focus: number;
  better: 'higher' | 'lower';
  ink: string;
  accent: string;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function ease(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

// Reuse the same grains in both directions. Their depth becomes their position
// between the curves. They are a fill, not a sample of individual requests.
let seed = 793;
const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const grains = Array.from({ length: 1024 }, () => {
  const d = random();
  return {
    depth: d * d,
    gap: d,
    dx: random() - 0.5,
    dy: random() - 0.5,
    size: 0.7 + random() * 0.85,
  };
});

export function drawImpact(
  ctx: CanvasRenderingContext2D,
  layer: ReturnType<typeof grainLayer>,
  data: ImpactData,
  frame: ImpactFrame,
) {
  const { width: w, height: h, phase, samples, speed, cursor, focus, ink, accent, better } = frame;
  const y = (v: number) => h * (1 - (v - data.bottom) / data.span);
  const fold = ease(phase / 0.85);
  const hinge = (w * (1 - fold)) / 2;
  const count = Math.ceil(Math.min(240, w / 2.3));
  const pitch = w / count;
  layer.reset();

  const before = new Path2D(),
    after = new Path2D();
  for (let i = 0; i <= count; i++) {
    const u = i / count,
      index = mix(1, samples, u);
    const a = y(data.past.at(index)),
      b = y(data.future.at(index));
    const x = hinge + u * (w - hinge);
    // The near edge stays pinned. The outer edge travels in a wider arc.
    const turn = ease((phase - 0.12 * u) / 0.73);
    const flight = 4 * turn * (1 - turn);
    const oldX = mix(hinge * (1 - u), x, turn);
    const oldY = a - flight * u * Math.min(a * 0.65, 48);
    const settle = ease((phase - 0.42 - 0.29 * u) / 0.29);
    const light = focus * Math.exp(-((index - cursor) ** 2) / (0.003 * samples ** 2));
    const air = flight + speed * u * 0.55;
    const colour = b < a === (better === 'higher') ? 2 : 3;
    before.lineTo(oldX, oldY);
    after.lineTo(x, b);

    for (let side = 0; side <= 1; side++) {
      const top = side ? b : oldY,
        centre = side ? x : oldX;
      const gap = Math.abs(a - b);
      const fade = mix(1, Math.min(1, gap / 20), settle);
      const density = Math.round(
        mix(Math.min(24, (h - top) / 5 + 5), Math.min(32, gap / 4 + 6), settle),
      );
      for (let j = 0; j < density; j++) {
        const g = grains[(i * 71 + j + side * 353) % grains.length];
        const scatter = air * (7 + 31 * g.gap) + light * 5;
        const px = centre + g.dx * (pitch * (side ? 1 : 0.8) + scatter);
        const target = side ? mix(b, a, g.depth) : mix(a, b, g.depth);
        const py = mix(top + (h - top) * g.depth, target, settle) + scatter * g.dy;
        const opacity = Math.min(
          1,
          (mix(0.84 - g.gap * 0.67, 0.82 - g.gap * 0.28, settle) + light * 0.3) * fade,
        );
        layer.dot(px, py, g.size, settle > g.depth ? colour : side, opacity);
      }
    }
  }
  layer.paint();
  ctx.lineWidth = 1.35;
  ctx.globalAlpha = 1;
  ctx.strokeStyle = accent;
  ctx.stroke(after);
  ctx.globalAlpha = 0.88 - 0.73 * Math.sin(Math.PI * fold);
  ctx.strokeStyle = ink;
  if (phase > 0.5) ctx.setLineDash([3, 3]);
  ctx.stroke(before);
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.35 * (1 - fold);
  ctx.fillStyle = ink;
  ctx.fillRect(hinge, -12, 1, h + 12);
  ctx.globalAlpha = 1;

  if (focus > 0) {
    const u = (cursor - 1) / (samples - 1);
    const x = hinge + (w - hinge) * u;
    for (const [cx, cy, colour] of [
      [mix(hinge * (1 - u), x, fold), y(data.past.at(cursor)), ink],
      [x, y(data.future.at(cursor)), accent],
    ] as const) {
      ctx.globalAlpha = 0.33 * focus;
      ctx.fillStyle = colour;
      ctx.fillRect(cx, 0, 1, h);
      ctx.globalAlpha = focus;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
